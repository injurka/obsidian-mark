---
type: internal
tags:
  - vue/internals
  - vue/internals/foundations
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Platform-Agnostic Design (Custom Renderers)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · renderer.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

**Концепция и Архитектура (Mental Model)**

- **`createRenderer(options)`** — фабрика: `options` деструктурируется в замыкание (`hostInsert`, `hostRemove`, `hostCreateElement`, `hostPatchProp`…), поэтому внутренние `patch`/`processElement` не принимают `options` аргументом — вызовы остаются monomorphic для V8.
- **Контракт `RendererOptions`:** `insert`, `remove`, `createElement`, `createText`, `setText`, `setElementText`, `parentNode`, `nextSibling`, `patchProp` — всё, что ядру нужно от платформы.
- **`runtime-dom`** реализует контракт в `nodeOps` + `patchProp` и передаёт его в `createRenderer`; инстанс кэшируется в модульной переменной `renderer` через `ensureRenderer()`.
- **Результат фабрики:** `{ render, hydrate, createApp: createAppAPI(render, hydrate) }` — `createApp` тоже платформо-независим.
- **Инвариант:** ни один модуль `runtime-core` не импортирует `runtime-dom`; связь только через объект `options` (иначе цикл в графе пакетов).
- **Генерики `createRenderer<HostNode, HostElement>`** фиксируют типы платформы: `runtime-dom` подставляет `Node`/`Element`, кастомный рендерер — свои.

**Визуализация (Mermaid)**

```mermaid
classDiagram
    class RuntimeCore {
        <<@vue/runtime-core>>
        +createRenderer(options: RendererOptions)
        +patch(n1, n2, container)
        +mountComponent(vnode)
    }

    class RendererOptions {
        <<Interface>>
        +createElement(type)
        +insert(el, parent, anchor)
        +patchProp(el, key, prevValue, nextValue)
        +setElementText(node, text)
    }

    class RuntimeDOM {
        <<@vue/runtime-dom>>
        +nodeOps (DOM API wraps)
        +patchProp (DOM Attributes/Properties)
    }

    class CustomRenderers {
        <<Vue Native / TresJS (WebGL) / Terminal>>
        +canvasOps
        +terminalOps
    }

    RuntimeDOM ..|> RendererOptions : Implements nodeOps
    CustomRenderers ..|> RendererOptions : Implements customOps
    RuntimeCore --> RendererOptions : Uses injected platform API
```

**Ссылки на исходный код**

- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (Фабрика `createRenderer` и основной алгоритм patch)
- [`packages/runtime-dom/src/nodeOps.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/nodeOps.ts) (DOM-специфичные операции: `createElement`, `insert`, etc.)
- [`packages/runtime-dom/src/patchProp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/patchProp.ts) (Обработка классов, стилей, атрибутов, событий для DOM)
- [`packages/runtime-dom/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/index.ts) (Точка входа, создающая DOM-рендерер)
- Канон темы: [[Reactivity in Depth]]

**Разбор реализации (Code Deep Dive)**

Пакет `runtime-core` экспортирует функцию `createRenderer`, которая принимает `options`. Внутри нее определяются сотни строк сложного кода VDOM diffing'а, которые изолированы в замыкании (Closure) для максимальной производительности:

```typescript
// packages/runtime-core/src/renderer.ts
export function createRenderer<HostNode, HostElement>(
  options: RendererOptions<HostNode, HostElement>
) {
  // Деструктуризация API платформы (Dependency Injection)
  const {
    insert: hostInsert,
    remove: hostRemove,
    createElement: hostCreateElement,
    createText: hostCreateText,
    patchProp: hostPatchProp,
    // ...
  } = options

  // Базовая функция рендеринга и diffing'а, ничего не знает про DOM
  const patch = (n1, n2, container, ...) => {
    if (n1 === n2) return
    // ...
    if (shapeFlag & ShapeFlags.ELEMENT) {
      processElement(n1, n2, container, ...)
    } else if (shapeFlag & ShapeFlags.COMPONENT) {
      processComponent(n1, n2, container, ...)
    }
  }

  const processElement = (n1, n2, container, ...) => {
    if (n1 == null) {
      // Использование инжектированного API
      const el = (n2.el = hostCreateElement(n2.type))
      hostInsert(el, container)
    } else {
      // ... patching
    }
  }

  return {
    render,
    hydrate,
    createApp: createAppAPI(render, hydrate)
  }
}
```

Пакет `runtime-dom` импортирует `createRenderer` и передает в него `nodeOps` (обертки над `document.createElement` и т.д.):

```typescript
// packages/runtime-dom/src/nodeOps.ts
export const nodeOps: Omit<RendererOptions<Node, Element>, 'patchProp'> = {
  insert: (child, parent, anchor) => {
    parent.insertBefore(child, anchor || null)
  },
  remove: child => {
    const parent = child.parentNode
    if (parent) {
      parent.removeChild(child)
    }
  },
  createElement: (tag, isSVG, is, props) => {
    const el = isSVG
      ? document.createElementNS(svgNS, tag)
      : document.createElement(tag, is ? { is } : undefined)
    return el
  },
  // ...
}
```

Затем `runtime-dom` кэширует созданный рендерер, чтобы не пересоздавать его при каждом вызове `createApp`:

```typescript
// packages/runtime-dom/src/index.ts
let renderer: Renderer<Element | ShadowRoot> | HydrationRenderer

function ensureRenderer() {
  return (
    renderer ||
    (renderer = createRenderer<Node, Element | ShadowRoot>(rendererOptions)) // rendererOptions = nodeOps + patchProp
  )
}

export const createApp = ((...args) => {
  const app = ensureRenderer().createApp(...args)
  // ... DOM специфичные переопределения (mount)
  return app
}) as CreateAppFunction<Element>
```

**Оптимизации и Edge Cases (Подводные камни)**

1.  **Мономорфность (Monomorphism) для V8:** Огромная фабрика `createRenderer` возвращает замыкание. Аргумент `options` используется внутри как локальные переменные (через деструктуризацию). Это помогает JavaScript-движкам вроде V8 (Chrome) и SpiderMonkey (Firefox) агрессивно инлайнить (inline) и оптимизировать эти функции, так как типы объектов не меняются (Monomorphic calls). Если бы `nodeOps` передавались при каждом вызове `patch(nodeOps, n1, n2)`, это привело бы к мегаморфности и снижению производительности JIT-компилятора.
2.  **Двойной Generic `createRenderer<HostNode, HostElement>`:** В TypeScript это обеспечивает строгую типизацию для Custom Renderers. Если вы пишете Canvas рендерер, `HostElement` будет вашим кастомным Canvas-объектом, и TS гарантирует, что методы `insert` и `createElement` будут работать именно с ним, а не с `HTMLElement`.
3.  **Изоляция платформы позволяет тестировать ядро в NodeJS:** `runtime-core` можно тестировать без JSDOM или Puppeteer, просто написав mock-объект `RendererOptions`, что делает тесты ядра молниеносными.
