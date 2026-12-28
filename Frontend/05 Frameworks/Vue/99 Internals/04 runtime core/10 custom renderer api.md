---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Custom Renderer API

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · renderer.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **Контракт `RendererOptions`:** `patchProp`, `insert`, `remove`, `createElement`, `createText`, `createComment`, `setText`, `setElementText`, `parentNode`, `nextSibling`, опциональные `querySelector`, `setScopeId`, `cloneNode`, `insertStaticContent`.
- **`createRenderer(options)` возвращает `{ render, createApp }`**, где `createApp` — из `createAppAPI(render)`; кастомный рендерер получает полный app-API: плагины, `provide`, `mixins`, `config`.
- **`runtime-dom` — эталонная реализация:** `nodeOps` (`insertBefore`, `removeChild`, `createElement`, …) плюс `patchProp` (attributes, DOM props, class, style, `innerHTML`, события).
- **События и `v-model` — целиком ответственность `patchProp`:** ядро передаёт только `key`/`prevValue`/`nextValue`, а `on*`-ключи превращаются в `addEventListener` в платформенном слое.
- **`insertStaticContent`** позволяет платформе клонировать поднятый статический HTML (`cloneNode`), а не собирать его из VNode заново.

## Визуализация (Mermaid)

```mermaid
flowchart LR
    A[Component Tree] -->|Render Function| B[Virtual DOM Tree]
    B --> C["runtime-core <br/>patch()"]

    subgraph Custom Renderer
        C -->|insert, setElementText...| D[nodeOps]
    end

    D --> E[DOM Browser <br/>runtime-dom]
    D --> F[WebGL / Canvas <br/>TresJS / TroisJS]
    D --> G[Terminal CLI]
```

## Ссылки на исходный код (Source Code References)
- **Интерфейс Custom Renderer:** [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (interface `RendererOptions`)
- **Реализация DOM рендерера (для примера):** [`packages/runtime-dom/src/nodeOps.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/nodeOps.ts) и [`packages/runtime-dom/src/patchProp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/patchProp.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Чтобы создать кастомный рендерер, нужно импортировать `createRenderer` из `@vue/runtime-core` и реализовать интерфейс `RendererOptions`.

```typescript
import { createRenderer } from '@vue/runtime-core'

// Пример создания рендерера для гипотетического Canvas API
const { render, createApp } = createRenderer({
  // Как обработать свойства узла (patch prop)
  patchProp(el, key, prevValue, nextValue) {
    if (key === 'x') el.setX(nextValue)
    if (key === 'y') el.setY(nextValue)
  },

  // Создание элемента
  createElement(type, isSVG, isCustomElement, vnodeProps) {
    return new CanvasNode(type) // Возвращаем инстанс хост-среды
  },

  // Вставка элемента в родителя
  insert(el, parent, anchor) {
    parent.addChild(el, anchor)
  },

  // Создание текстовой ноды
  createText(text) {
    return new CanvasTextNode(text)
  },

  setElementText(node, text) {
    node.text = text
  },

  // ... и другие базовые CRUD операции: remove, parentNode, nextSibling
})

// Теперь мы можем использовать createApp, как в вебе
const app = createApp(App)
// Но монтироваться он будет в Canvas-контейнер
app.mount(document.getElementById('my-canvas-layer'))
```

## Оптимизации и Edge Cases (Подводные камни)

- **Производительность:** Все вызовы `nodeOps` происходят синхронно во время фазы patch. Если ваш кастомный API медленный (например, общение с физическим девайсом через Serial Port), это заблокирует весь поток рендеринга. В таких случаях операции нужно ставить в очередь (buffer) внутри ваших `nodeOps` и флашить асинхронно.
- **События (Event Handling):** `createRenderer` не знает ничего про `addEventListener`. Всю логику навешивания и отписки событий нужно реализовывать внутри метода `patchProp`, перехватывая ключи, начинающиеся на `on` (например, `onClick`). Именно так работает `runtime-dom`, кешируя функции-обработчики (Event Invokers) для избежания лишних вызовов `removeEventListener/addEventListener`.
