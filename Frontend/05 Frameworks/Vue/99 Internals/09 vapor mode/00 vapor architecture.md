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

# 00 Vapor Architecture: Mental Model & Overview

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Opt-in стратегия:** тот же SFC, но с флагом `vapor: true` — компилятор выдаёт императивные DOM-вызовы вместо VNode-дерева, рантайм подменяется на Vapor-версию без VDOM-патчера.
- **Codegen:** статика шаблона уходит в `template('<div>…</div>')` (один `HTMLTemplateElement` на модуль), инстанс получает DOM через `cloneNode(true)`; динамика — `renderEffect(() => setText(n1, _ctx.count))`.
- **Навигация по DOM, а не по VNode:** компилятор адресует узлы индексами `children(n0, 0, 1)` и раздаёт их локальным переменным `n0`, `n1`…, поэтому в рантайме нет обхода дерева.
- **Гранулярность:** обновление `count` перезапускает только колбэк своего биндинга, рендер компонента целиком не выполняется, VNodes не аллоцируются.
- **Пакеты:** `@vue/compiler-vapor` (IR + codegen) и `@vue/runtime-vapor` (DOM ops, delegate, renderEffect); `runtime-core` для Vapor-компонента не нужен.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    subgraph Vue Standard [Standard VDOM Vue]
        A1[Template] -->|Compiler| B1[Render Function returning VNodes]
        B1 -->|Runtime| C1[VDOM Patching / Diffing]
        C1 -->|DOM Ops| D[Browser DOM]
    end

    subgraph Vapor Mode [Vapor Mode Vue]
        A2[Template] -->|Vapor Compiler| B2[IR - Intermediate Representation]
        B2 -->|Codegen| C2[Imperative DOM Ops + renderEffect bindings]
        C2 -->|Direct Exec| D
    end
    
    style Vapor Mode fill:#1a3b2b,stroke:#42b883,stroke-width:2px
```

## Списки исходного кода (Source Code References)

- `packages/compiler-vapor/src/compile.ts` — Точка входа компилятора Vapor.
- `packages/runtime-vapor/src/render.ts` — Рантайм для Vapor компонентов.
- `packages/runtime-vapor/src/renderWatch.ts` — Реализация эффектов для обновления DOM.

## Разбор реализации (Code Deep Dive)

В классическом Vue `setup()` возвращает данные или рендер-функцию, а компилятор генерирует `_createElementVNode`.
В Vapor Mode компилятор генерирует код, который создает статические узлы через `template.cloneNode(true)` и навешивает реактивность.

Пример шаблона:
```html
<div id="app">
  <h1>{{ count }}</h1>
</div>
```

Скомпилированный Vapor-код (упрощенно):
```typescript
import { template, children, renderEffect, setText } from 'vue/vapor'

// Статический HTML выносится на уровень модуля
const t0 = template('<div id="app"><h1></h1></div>')

export function render(_ctx) {
  // 1. Клонирование статического поддерева (очень быстрая операция браузера)
  const n0 = t0()
  
  // 2. Получение ссылок на динамические узлы (через обход children)
  const n1 = children(n0, 0) // <h1>
  
  // 3. Создание мелкогранулярного эффекта
  renderEffect(() => {
    setText(n1, _ctx.count)
  })
  
  return n0
}
```

Здесь `template()` создает `<template>` элемент под капотом и использует `.cloneNode(true)`. Это значительно быстрее, чем множественные `document.createElement`.

## Оптимизации и Edge Cases (Подводные камни)

1. **Клонирование шаблонов vs CreateElement:** В отличие от React, Vapor парсит статические части шаблона один раз в элемент `<template>`, а затем вызывает `cloneNode(true)`. Браузеры оптимизируют клонирование глубоких узлов на уровне C++, что дает огромный буст при создании компонентов.
2. **Память и Замыкания:** Поскольку обновления точечные, мы плодим много функций для `renderEffect`. В больших списках (например, `v-for` на 1000 элементов) это может означать 1000 замыканий. Рантайм Vapor жестко оптимизирует структуру этих эффектов, избегая лишних абстракций, чтобы минимизировать аллокации.
3. **Отсутствие VDOM:** Мы теряем возможность легко писать кастомные рендер-функции с JSX (т.к. JSX обычно возвращает VNodes). Vapor — это в первую очередь результат компиляции `.vue` (SFC) файлов.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
