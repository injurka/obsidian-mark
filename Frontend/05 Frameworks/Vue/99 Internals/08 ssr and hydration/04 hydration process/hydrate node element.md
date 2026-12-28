---
type: internal
tags:
  - vue/internals
  - vue/internals/ssr
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Server-Side Rendering (SSR)]]"
---

# Hydration: Node & Element Matching

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · hydration.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **`hydrateNode(node, vnode, parentComponent)`** — рекурсия параллельно по DOM и VNode-дереву; первым делом `vnode.el = node`, дальше ветвление по `shapeFlag`: `ELEMENT` → `hydrateElement`, `COMPONENT` → instance + `setupComponent` + `subTree`, `TEXT_CHILDREN` → переход дальше.
- **Возвращает следующий sibling**, поэтому стек не нужен: дети идут по `el.firstChild`, продвигаясь по возвращённому указателю.
- **`hydrateElement` не трогает DOM** — только навешивает отсутствовавшие слушатели из `vnode.props` (`isOn` → `patchEvent`).
- **Инвариант:** порядок и типы узлов совпадают 1-to-1; расхождение уходит в mismatch-ветку.

## Визуализация

```mermaid
flowchart TD
    A["Start Hydration: app.mount('#app')"] --> B{Is Server Rendered?}
    B -- Yes --> C["hydrate(vnode, container)"]
    B -- No --> D["mount(vnode, container)"]

    C --> E["hydrateNode(node, vnode)"]
    E --> F{Node Type Match?}
    F -- Yes (Element) --> G[hydrateElement]
    F -- Yes (Text/Comment) --> H[Bind text/comment]
    F -- No --> I[Mismatch Recovery: Patch / Replace]

    G --> J[Attach Event Listeners]
    G --> K[hydrateChildren loop]
    K --> E
```

## Списки исходного кода

- [`packages/runtime-core/src/hydration.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts): Главный модуль гидратации.
- Функции: `hydrateNode`, `hydrateElement`, `hydrateChildren`.

## Разбор реализации

Гидратация реализована как рекурсивная функция обхода реального DOM, которая движется параллельно обходу VNode-дерева. Функция возвращает следующий DOM-узел (sibling), чтобы продолжить обход.

```typescript
// packages/runtime-core/src/hydration.ts (упрощенно)

function hydrateNode(
  node: Node, // Реальный DOM-узел из SSR HTML
  vnode: VNode, // Виртуальный узел из JS
  parentComponent: ComponentInternalInstance | null
): Node | null {
  // 1. Привязываем реальный DOM к VNode
  vnode.el = node

  const { type, shapeFlag } = vnode

  // 2. Делегируем гидратацию в зависимости от типа
  if (shapeFlag & ShapeFlags.ELEMENT) {
    return hydrateElement(node as Element, vnode, parentComponent)
  } else if (shapeFlag & ShapeFlags.COMPONENT) {
    // Для компонента гидратируем его subTree
    const instance = createComponentInstance(vnode, parentComponent)
    setupComponent(instance)
    return hydrateNode(node, instance.subTree, instance)
  } else if (shapeFlag & ShapeFlags.TEXT_CHILDREN) {
    // Текстовые узлы
    return node.nextSibling
  }

  return node.nextSibling
}

function hydrateElement(
  el: Element,
  vnode: VNode,
  parentComponent: ComponentInternalInstance | null
) {
  // Навешиваем слушатели событий (v-on)
  if (vnode.props) {
    for (const key in vnode.props) {
      if (isOn(key)) { // например onClick
        patchEvent(el, key, null, vnode.props[key], parentComponent)
      }
    }
  }

  // Рекурсивно гидратируем детей
  if (vnode.shapeFlag & ShapeFlags.ARRAY_CHILDREN) {
    let nextNode = el.firstChild
    for (let i = 0; i < vnode.children.length; i++) {
      // hydrateNode возвращает следующий узел
      nextNode = hydrateNode(nextNode, vnode.children[i], parentComponent)
    }
  }

  return el.nextSibling
}
```

## Оптимизации и Edge Cases

1. **Кэшированные узлы.** В `hydrateElement` проверяется `patchFlag` и значение `PatchFlags.CACHED`. Условия проверки расхождений зависят и от режима сборки. Не стоит ожидать полного пропуска гидратации для любой статической ветви.
2.  **Двусвязные списки:** Обход DOM идет с помощью `node.nextSibling` и `el.firstChild`. Это максимально быстрый способ итерации по DOM-дереву (быстрее, чем `childNodes[i]`), который не аллоцирует новые массивы.
3.  **Комментарии как маркеры:** Vue часто использует пустые HTML-комментарии `<!-- -->` как якоря (anchors) для условного рендеринга (`v-if="false"`), чтобы при гидратации знать, где именно в DOM находится "пустой" VNode.

## Связанное

- [[Server-Side Rendering (SSR)]]
