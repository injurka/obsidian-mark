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

# VNode Shape and Types

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · vnode.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **Плоский `interface VNode` с фиксированным набором полей:** `type`, `props`, `key`, `ref`, `el`, `children`, `component`, `appContext`, `shapeFlag`, `patchFlag`, `dynamicProps`, `dynamicChildren`, `dirs`, `suspense`.
- **Моноформность ради V8:** `createBaseVNode` инициализирует все ключи сразу (в том числе `null`), объект никогда не меняет форму — один Hidden Class на все VNode.
- **`type` — три пространства значений:** строка (элемент), объект/функция (компонент), внутренний `Symbol` (`Text`, `Comment`, `Fragment`, `Static`) — Symbol исключает коллизию с реальным тегом.
- **Компилятор зовёт не `createVNode`, а `createBaseVNode` / `createElementBlock`** — обходит пользовательскую нормализацию и сразу проставляет `patchFlag`/`dynamicProps`.
- **`el` и `component` заполняет рендерер при mount** (до этого `null`); `appContext` проставляется только корневому VNode при `app.mount()`.

## Визуализация (Mermaid)

```mermaid
classDiagram
    class VNode {
        +Symbol|String|Object type
        +Object props
        +Array|String children
        +Number shapeFlag
        +Number patchFlag
        +Object component
        +Object el
        +Object appContext
    }

    class ElementVNode {
        type: 'div'
        shapeFlag: ELEMENT
    }

    class ComponentVNode {
        type: ComponentOptions
        shapeFlag: STATEFUL_COMPONENT
        component: ComponentInternalInstance
    }

    class TextVNode {
        type: Symbol(Text)
        children: 'Hello'
    }

    VNode <|-- ElementVNode
    VNode <|-- ComponentVNode
    VNode <|-- TextVNode
```

## Ссылки на исходный код (Source Code References)
- **Определение VNode:** [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (интерфейс `VNode` и фабрика `createVNode`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Ключевая функция ядра — `createVNode` (которая часто алиасится как `h` для ручного использования). Во время компиляции шаблонов (Compiler DOM) большинство вызовов компилируется не в `createVNode`, а в `createBaseVNode` или `createElementBlock` для оптимизации.

```typescript
// packages/runtime-core/src/vnode.ts

export interface VNode<
  HostNode = any,
  HostElement = any,
  ExtraProps = { [key: string]: any }
> {
  // Идентификатор узла (строка для DOM, объект для компонента, Symbol для текста/фрагмента)
  type: VNodeTypes
  // Свойства и атрибуты
  props: (VNodeProps & ExtraProps) | null
  // Ключ для алгоритма diffing
  key: string | number | symbol | null
  // Ссылка на реальный DOM узел (создается при mount)
  el: HostNode | null
  // Дочерние элементы
  children: VNodeNormalizedChildren

  // --- Оптимизации компилятора (Block Tree) ---
  patchFlag: number
  dynamicProps: string[] | null
  dynamicChildren: VNode[] | null

  // --- Битовые маски для быстрой маршрутизации в patch() ---
  shapeFlag: number

  // Ссылка на инстанс компонента (если VNode описывает компонент)
  component: ComponentInternalInstance | null
  // Ссылка на контекст (нужно для Provide/Inject и плагинов)
  appContext: AppContext | null
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Морфология объектов (Monomorphic Classes):** Объект `VNode` в Vue 3 всегда создается с полным набором ключей. Даже если узел не имеет `props` или `children`, ключи всё равно инициализируются как `null`. Это гарантирует, что V8 сгенерирует единый Hidden Class (Shape) для всех VNodes. Если бы ключи динамически добавлялись (`vnode.props = ...`), это вызвало бы деоптимизацию памяти и скорости доступа (Polymorphic/Megamorphic state).
- **Символы (Symbols):** Внутренние типы нод, такие как `Text`, `Comment`, `Fragment`, `Static` определяются с помощью `Symbol()`. Это защищает от конфликтов с тегами (например, чтобы нельзя было случайно срендерить `<Text>`).
- **Блоки (Blocks) и Динамические дети:** Свойства `patchFlag`, `dynamicProps` и `dynamicChildren` — это часть новой архитектуры Compiler-Informed Virtual DOM. Они позволяют `runtime-core` пропускать рекурсивный обход статических частей шаблона, сводя Diffing к O(Количество динамических узлов), а не O(Размер дерева).
