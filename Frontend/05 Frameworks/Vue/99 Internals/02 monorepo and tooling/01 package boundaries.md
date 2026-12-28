---
type: internal
tags:
  - vue/internals
  - vue/internals/tooling
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Package Boundaries & Architecture Layers

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · index.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/src/index.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## Концепция и Архитектура (Mental Model)

- **Три слоя с односторонними зависимостями:** `vue` (фасад) → `runtime-dom`/`compiler-dom` → `runtime-core`/`compiler-core` → `shared`; обратных импортов нет.
- **`runtime-core` знает о платформе только через `RendererOptions`** (`insert`, `remove`, `createElement`, `createText`, `setText`, `setElementText`, `parentNode`, `nextSibling`, `patchProp`).
- **Связь reactivity ↔ runtime — через колбэк:** `runtime-core` создаёт `ReactiveEffect(fn, scheduler)` и передаёт его в `reactivity`; сама `reactivity` про VDOM не знает.
- **`@vue/shared` не публикуется отдельным пакетом:** Rollup инлайнит его в каждый бандл, иначе — лишние импорты мелких функций в рантайме.
- **`compiler-*` и `runtime-*` независимы:** компилятор не импортирует рантайм, а только генерирует вызовы хелперов по имени.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    subgraph "High-Level API (Facade)"
        V["vue"] --> RDOM
        V --> CDOM
    end

    subgraph "Runtime Layer"
        RDOM["@vue/runtime-dom<br/>DOM-specific APIs"] --> RCORE["@vue/runtime-core<br/>Platform agnostic VDOM"]
        RCORE --> REA["@vue/reactivity<br/>Proxy-based reactivity"]
    end

    subgraph "Compiler Layer"
        CDOM["@vue/compiler-dom<br/>HTML/v-model handling"] --> CCORE["@vue/compiler-core<br/>AST & Codegen"]
    end

    subgraph "Shared Utils"
        SH["@vue/shared<br/>Utilities & Constants"]
    end

    RDOM -.-> SH
    RCORE -.-> SH
    REA -.-> SH
    CDOM -.-> SH
    CCORE -.-> SH

    style RCORE fill:#003c71,color:#fff,stroke:#fff
    style REA fill:#ff9c00,stroke:#333,color:#fff
    style V fill:#42b883,color:#fff
```

## Ссылки на исходный код
- [`packages/vue/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/src/index.ts) — фасад (точка сборки).
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — платформо-независимый движок VDOM.
- [`packages/runtime-dom/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/index.ts) — имплементация DOM-методов и вызов `createRenderer`.
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

В [`packages/runtime-core`](https://github.com/vuejs/core/tree/v3.5.47/packages/runtime-core) определен интерфейс рендерера. Он принимает объект `NodeOps`, который описывает, как работать с реальным окружением:

```typescript
// packages/runtime-core/src/renderer.ts
export interface RendererOptions<HostNode = RendererNode, HostElement = RendererElement> {
  insert(el: HostNode, parent: HostElement, anchor?: HostNode | null): void
  remove(el: HostNode): void
  createElement(type: string, isSVG?: boolean, isCustomizedBuiltIn?: string): HostElement
  // ... другие методы
}

export function createRenderer<HostNode, HostElement>(
  options: RendererOptions<HostNode, HostElement>
) {
  const render = (vnode, container) => { /* логика патчинга vdom */ }
  return { render, createApp: createAppAPI(render) }
}
```

Слой `runtime-dom` передает реальные DOM API в этот генератор:

```typescript
// packages/runtime-dom/src/nodeOps.ts
export const nodeOps: Omit<RendererOptions<Node, Element>, 'patchProp'> = {
  insert: (child, parent, anchor) => {
    parent.insertBefore(child, anchor || null)
  },
  remove: child => {
    const parent = child.parentNode
    if (parent) parent.removeChild(child)
  },
  createElement: (tag, isSVG, is, props) => {
    return isSVG
      ? document.createElementNS(svgNS, tag)
      : document.createElement(tag, is ? { is } : undefined)
  }
}

// Создание конкретного DOM-рендерера
const renderer = createRenderer(nodeOps)
```

## Оптимизации и Edge Cases (Подводные камни)

- **Пакет `@vue/shared`:** Содержит хелперы вроде `isObject`, `hasOwn` и словари флагов (ShapeFlags). Он не собирается в отдельный npm-пакет (хотя существует физически), а инлайнится (bundling) во все остальные пакеты с помощью Rollup. Это избавляет от накладных расходов на импорты мелких функций при выполнении в браузере.
- **Предотвращение циклических зависимостей:** Разделение `runtime-core` и `reactivity` жестко контролируется. Реактивность не может вызывать функции VDOM. Для связи (например, вызова обновления компонента при мутации реактивного состояния) используется механизм `ReactiveEffect` (эффекты передаются из `runtime-core` в `reactivity` как коллбеки).
- **Custom Renderers:** Благодаря такому разделению созданы библиотеки типа `vue3-pixi` (Canvas/WebGL рендеринг), `nativescript-vue` (мобильная разработка) или `vue-termui` (рендеринг в терминале) — они просто предоставляют свои `nodeOps` в `createRenderer`.
