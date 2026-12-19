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

# 03 Vapor Components & Props

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Vapor-компонент — вызов функции:** родитель вызывает `_createComponent(Child, { count: () => _ctx.count })` и вставляет возвращённый DOM в свой шаблон.
- **Пропсы передаются геттерами**, а не скопированными значениями: реактивность сохраняется на границе компонента.
- **Внутри `Child`** чтение пропса компилируется в вызов геттера, поэтому обновление родителя не патчит ребёнка, а триггерит его собственный эффект.
- **Убран пласт VDOM-логики** (component resolution через VNode, patching): инстанс, слоты и lifecycle создаются точечно — отсюда «cheap abstractions».

## Визуализация (Mermaid)

```mermaid
graph TD
    subgraph VDOM Components
        P[Parent render fn] -->|Create VNode| VC[Component VNode]
        VC -->|Patch| PI[Component Instance Setup]
        PI -->|Run Child Render| CV[Child VNode]
        CV --> DOM1[Browser DOM]
    end

    subgraph Vapor Components
        VP[Parent setup/render] -->|"Function call: createComponent()"| C[Child Component Func]
        C -->|Return DOM| VP
        VP -->|Insert| DOM2[Browser DOM]
    end
```

## Списки исходного кода (Source Code References)

- `packages/runtime-vapor/src/component.ts` — Создание экземпляра и монтирование.
- `packages/runtime-vapor/src/componentProps.ts` — Инициализация и обновление пропсов.

## Разбор реализации (Code Deep Dive)

Когда компилятор видит `<Child :count="count" />`, он генерирует:

```typescript
import { createComponent, insert } from 'vue/vapor'
import Child from './Child.vue'

export function render(_ctx) {
  // ...
  const childInstance = createComponent(Child, [
    // Props передаются как функции-геттеры!
    { count: () => _ctx.count }
  ])
  
  // Компонент возвращает фрагмент DOM, который мы вставляем в дерево
  insert(childInstance.block, parentNode)
}
```

Внутри `Child.vue` пропсы компилируются так, чтобы читать из этих геттеров:

```typescript
// Child.vue (упрощенный setup)
export function setup(props) {
  // props.count под капотом вызывает переданный геттер () => parent.count
  // Поэтому пропсы остаются реактивными без надобности создавать Proxy-объекты для всего объекта props!
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Реактивные Геттеры вместо Proxy:** В VDOM Vue объект `props` оборачивается в глубокий `reactive()` / `Proxy`, чтобы перехватывать изменения. Это дорого. В Vapor Mode пропсы передаются как массив словарей геттеров `() => ctx.value`. Это значит, что доступ к `props.count` — это просто вызов функции. Эффект родителя перехватывается эффектом ребенка (если ребенок использует пропс в своем `renderEffect`).
2. **Слоты как функции:** Слоты (`<slot>`) в Vapor — это тоже функции, возвращающие клонированные куски DOM. Родитель передает эти функции ребенку. Ребенок вызывает их там, где находится `<!--slot-->` anchor, и вставляет результат. Нет VNode-деревьев слотов.
3. **`emits` и События:** События компонентов не всплывают через нативный DOM, как обычные события. Вызов `emit('foo')` в ребенке напрямую вызывает функцию, которую родитель передал в конфигурации пропсов при `createComponent`. Это синхронный, прямой вызов JS-функции.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
