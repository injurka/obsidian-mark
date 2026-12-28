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

# 00 Runtime Architecture (Runtime Core)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · renderer.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **Три слоя и одна точка входа.** `createRenderer(options)` → `baseCreateRenderer` → `{ render, hydrate, createApp: createAppAPI(render) }`. `runtime-core` не импортирует DOM: весь доступ к платформе идёт через `RendererOptions` (`insert`, `remove`, `createElement`, `createText`, `createComment`, `setText`, `setElementText`, `parentNode`, `nextSibling`, `patchProp`).
- **`patch` — единственный маршрутизатор дерева.** Диспетчеризация сначала по `n2.type` (`Text`, `Comment`, `Fragment`, `Static`), затем по `shapeFlag & ShapeFlags.*` (`ELEMENT`, `COMPONENT`, `TELEPORT`, `SUSPENSE`). Инвариант входа: при `!isSameVNodeType(n1, n2)` старый узел сначала уходит в `unmount`, а `n1` обнуляется — дальше работает ветка mount.
- **Корень живёт на контейнере.** `render(vnode, container)` сравнивает `container._vnode` с новым VNode и в конце всегда пишет `container._vnode = vnode`; при `vnode == null` — `unmount` предыдущего корня.
- **`baseCreateRenderer` — одно мега-замыкание (~2000 строк).** `host*`-операции деструктурируются один раз и остаются в лексическом окружении `patch`/`mount`/`unmount`, чтобы не протаскивать `options` через каждый вызов (V8 читает замыкание быстрее, чем объект-аргумент).
- **Эффект рендера.** В `setupRenderEffect` рендерер связывает `componentUpdateFn` с `ReactiveEffect`. Реактивность задействована также при подготовке props, обработке результата setup и настройке наблюдателей.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[createRenderer] -->|Возвращает| B(render)
    A -->|Возвращает| C(createApp)

    B --> D{VNode == null?}
    D -->|Да| E[unmount]
    D -->|Нет| F[patch]

    F --> G{Тип VNode?}
    G -->|Component| H[processComponent]
    G -->|Element| I[processElement]
    G -->|Text/Comment| J[processText]

    H --> K[mountComponent]
    K --> L[setupComponent]
    K --> M[setupRenderEffect]
    M -->|Track| N["(Reactivity System)"]
```

## Ссылки на исходный код (Source Code References)
- **Точка входа рендерера:** [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts)
- **Компонентная модель:** [`packages/runtime-core/src/component.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts)
- **VNode API:** [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В основе архитектуры лежит паттерн Фабрика. Функция `createRenderer` принимает объект с платформо-специфичными операциями (nodeOps) и возвращает функции `render` и `createApp`.

```typescript
// packages/runtime-core/src/renderer.ts

// Абстрактный интерфейс для взаимодействия с платформой
export interface RendererOptions<HostNode = RendererNode, HostElement = RendererElement> {
  insert(el: HostNode, parent: HostElement, anchor?: HostNode | null): void
  remove(el: HostNode): void
  createElement(type: string): HostElement
  createText(text: string): HostNode
  // ... другие методы
}

export function createRenderer<HostNode, HostElement>(
  options: RendererOptions<HostNode, HostElement>
) {
  return baseCreateRenderer<HostNode, HostElement>(options)
}

function baseCreateRenderer(options: RendererOptions, hydrate?: typeof hydrateCore) {
  // Деструктуризация методов платформы
  const {
    insert: hostInsert,
    remove: hostRemove,
    createElement: hostCreateElement,
  } = options

  // Сердце рендерера — функция patch. Вызывает рекурсивный обход дерева.
  const patch = (n1, n2, container, anchor = null, parentComponent = null) => {
    if (n1 === n2) return
    // Unmount старой ноды, если типы не совпадают
    if (n1 && !isSameVNodeType(n1, n2)) {
      unmount(n1, parentComponent, parentSuspense, true)
      n1 = null
    }

    const { type, shapeFlag } = n2
    // Маршрутизация по типам VNode с использованием битовых масок (shapeFlag)
    if (shapeFlag & ShapeFlags.ELEMENT) {
      processElement(n1, n2, container, anchor, parentComponent)
    } else if (shapeFlag & ShapeFlags.COMPONENT) {
      processComponent(n1, n2, container, anchor, parentComponent)
    } // ...
  }

  const render = (vnode, container) => {
    if (vnode == null) {
      if (container._vnode) unmount(container._vnode, null, null, true)
    } else {
      patch(container._vnode || null, vnode, container)
    }
    container._vnode = vnode
  }

  return {
    render,
    hydrate,
    createApp: createAppAPI(render)
  }
}
```

**Ключевые моменты:**
1. **Замыкания (Closures):** `baseCreateRenderer` — это огромная функция (~2000 строк). Использование замыкания позволяет избежать передачи `options` во все внутренние функции (`patch`, `mount`, `unmount`), что сильно улучшает производительность, так как JS-движок (V8) отлично оптимизирует доступ к переменным в замыкании.
2. **Абстракция:** `hostCreateElement` ничего не знает про `document.createElement`. Это делает возможным рендеринг в консоль или PDF.

## Оптимизации и Edge Cases (Подводные камни)

- **Tree-shaking (Dead Code Elimination):** В ядре активно используются константы вроде `__DEV__` или `__FEATURE_SUSPENSE__`. При сборке (Rollup + Terser/esbuild) эти константы заменяются на `false` в production, и целые ветви логики удаляются, делая бандл минимальным.
- **Megamorphic Functions:** Функция `patch` полиморфна, но благодаря тому, что `type` и `shapeFlag` проверяются быстро (через побитовое "И"), JS-движок строит эффективные inline-кэши (IC).
- **Разделение фаз:** Инициализация (setup) и рендеринг (render) четко разделены. `setup()` вызывается только один раз, а `render()` может вызываться множество раз (через реактивный `effect`).
