---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-13
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# 02 Runtime Vapor: Reactivity Bindings (No VDOM)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Рендер-функции компонента нет:** связь «состояние → конкретный DOM-узел» фиксируется на компиляции/инициализации, а не выводится diffing'ом.
- **Каждый биндинг — свой `renderEffect`:** изменение `count` перезапускает только `setText(n1, ...)`, остальное дерево не затрагивается.
- **Механика та же, что в `@vue/reactivity`:** чтение `_ctx.message` внутри эффекта даёт `track`, запись — `trigger`; меняется только владелец эффекта.
- **Инвариант:** список зависимостей узла статичен (из шаблона), поэтому в рантайме нет проверок типов узлов и сравнения деревьев.

## Визуализация (Mermaid)

```mermaid
graph TD
    subgraph VDOM Vue
        RefA[Ref: count] -->|Trigger| RenderFn[Component Render Fn]
        RenderFn -->|Generate| NewVNode[New VNode Tree]
        NewVNode -->|Patch/Diff| DOM1[Browser DOM]
    end

    subgraph Vapor Mode Vue
        RefB[Ref: count] -->|Trigger| VaporEffect[renderEffect: setText]
        VaporEffect -->|Direct Mutation| DOM2[Browser DOM Node]
    end
    
    style Vapor Mode Vue fill:#1a3b2b,stroke:#42b883,stroke-width:2px
```

## Списки исходного кода (Source Code References)

- `packages/runtime-vapor/src/renderWatch.ts` — Создание эффектов для привязок.
- `packages/runtime-vapor/src/dom/prop.ts` — Биндинги свойств/атрибутов (v-bind).
- `packages/reactivity/src/effect.ts` — Базовая система реактивности (используется под капотом).

## Разбор реализации (Code Deep Dive)

В коде Vapor Mode связывание состояния и DOM выглядит так:

```typescript
import { renderEffect, setText, setDynamicProp } from 'vue/vapor'

// Внутри setup функции Vapor компонента:
export function render(_ctx) {
  const n1 = ... // ссылка на элемент <div>
  
  // Привязка текста
  renderEffect(() => {
    setText(n1, _ctx.message)
  })

  // Привязка атрибутов (v-bind:id="dynamicId")
  renderEffect(() => {
    setDynamicProp(n1, 'id', _ctx.dynamicId)
  })
}
```

Что делает `renderEffect`? По сути, это обертка над стандартным `effect` из пакета `@vue/reactivity`. Когда `_ctx.message` читается внутри функции, `effect` отслеживает эту зависимость (track). Когда `_ctx.message` меняется, эффект перезапускается (trigger). 

## Оптимизации и Edge Cases (Подводные камни)

1. **Группировка эффектов:** Создавать отдельный эффект на каждый атрибут дорого. Vapor Compiler умеет группировать несколько биндингов в один `renderEffect`, если они обновляются вместе (зависят от одного выражения).
2. **Batching:** Обновления в Vapor Mode, как и в VDOM Vue, батчатся (собираются в пакет). Если мы изменим `message` 10 раз синхронно, `renderEffect` сработает только один раз в следующем микротаске (nextTick), чтобы не перерисовывать DOM впустую.
3. **Property vs Attribute:** Разница между `element.value = ...` и `element.setAttribute('value', ...)` критична. Утилита `setDynamicProp` содержит сложную логику определения (check), как именно мутировать элемент, опираясь на спецификацию HTML и тип элемента (например, `input.value` должно ставиться как свойство (property), а кастомные атрибуты — через `setAttribute`). Это "тяжелое наследие" веба инкапсулировано в `runtime-vapor`.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
