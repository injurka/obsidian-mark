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

# Mount vs Patch

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · renderer.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`patch` — три выхода:** `n1 === n2` → немедленный return (static hoisting); `!isSameVNodeType(n1, n2)` → `unmount(n1)`, `n1 = null`; иначе маршрутизация по `type`/`shapeFlag`.
- **`isSameVNodeType` = `n1.type === n2.type && n1.key === n2.key`** — единственный критерий переиспользования DOM-узла.
- **`process*` — тонкие гейты mount/patch:** `processElement` вызывает `mountElement` при `n1 == null` и `patchElement` иначе; так же `processComponent` → `mountComponent`/`updateComponent`.
- **`patchElement` переносит ссылку `n2.el = n1.el`** и не ищет узел в DOM; при наличии `n2.dynamicProps` патчит только перечисленные ключи через `hostPatchProp`, иначе вызывает `patchProps` для всего объекта.
- **`anchor` вычисляется до unmount** (`getNextHostNode(n1)`): после удаления старого узла точку вставки уже не найти.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["patch(n1, n2, container)"] --> B{n1 == null?}

    B -->|"Да (Mount)"| C{Тип n2?}
    C -->|Element| D[mountElement]
    C -->|Component| E[mountComponent]
    C -->|Text| F[HostCreateText -> HostInsert]

    B -->|"Нет (Update)"| G{n1.type == n2.type?}
    G -->|"Нет (Типы разные)"| H["unmount(n1) <br/> n1 = null <br/> go to Mount"]
    G -->|Да| I{Тип n2?}

    I -->|Element| J[patchElement]
    I -->|Component| K[updateComponent]

    D --> L[Создание DOM, обработка props, рекурсивный mount children]
    J --> M[patchProps, patchChildren]
```

## Ссылки на исходный код (Source Code References)
- **Точка маршрутизации:** [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (функция `patch`)
- **Монтирование:** `mountElement`, `mountComponent`
- **Обновление:** `patchElement`, `updateComponent`
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Посмотрим на архитектуру функции `patch`, которая обрабатывает этот поток:

```typescript
// packages/runtime-core/src/renderer.ts

const patch = (
  n1: VNode | null, // Старый VNode (null если Mount)
  n2: VNode,        // Новый VNode
  container: RendererElement,
  anchor: RendererNode | null = null,
  parentComponent: ComponentInternalInstance | null = null,
  parentSuspense: SuspenseBoundary | null = null,
  isSVG = false,
  slotScopeIds: string[] | null = null,
  optimized = __DEV__ && isHmrUpdating ? false : !!n2.dynamicChildren
) => {
  // 1. Быстрый выход: узлы идентичны по ссылке (Static Hoisting)
  if (n1 === n2) {
    return
  }

  // 2. Если типы не совпадают (div -> span), старый узел полностью уничтожается
  if (n1 && !isSameVNodeType(n1, n2)) {
    anchor = getNextHostNode(n1) // Запоминаем позицию для вставки нового узла
    unmount(n1, parentComponent, parentSuspense, true)
    n1 = null // Приравниваем n1 к null, форсируя Mount на следующем шаге
  }

  const { type, ref, shapeFlag } = n2

  // 3. Маршрутизация на основе shapeFlag
  switch (type) {
    case Text:
      processText(n1, n2, container, anchor)
      break
    case Comment:
      processCommentNode(n1, n2, container, anchor)
      break
    // ... Fragment, Static
    default:
      if (shapeFlag & ShapeFlags.ELEMENT) {
        processElement(n1, n2, container, anchor, ...)
      } else if (shapeFlag & ShapeFlags.COMPONENT) {
        processComponent(n1, n2, container, anchor, ...)
      } // ...
  }
}

const processElement = (n1, n2, container, anchor, ...) => {
  if (n1 == null) {
    // Mount фаза
    mountElement(n2, container, anchor, ...)
  } else {
    // Patch фаза
    patchElement(n1, n2, parentComponent, ...)
  }
}
```

Внутри `patchElement`:
```typescript
const patchElement = (n1, n2, ...) => {
  const el = (n2.el = n1.el!) // Переносим ссылку на DOM узел из n1 в n2
  const oldProps = n1.props || EMPTY_OBJ
  const newProps = n2.props || EMPTY_OBJ

  // Обновление детей (здесь запускается алгоритм Diffing)
  patchChildren(n1, n2, el, null, parentComponent, parentSuspense, isSVG)

  // Обновление атрибутов/свойств, если они изменились
  if (n2.dynamicProps) {
    // Block Tree Optimization: патчим только изменившиеся пропсы (например, :class)
    for (let i = 0; i < n2.dynamicProps.length; i++) {
      const key = n2.dynamicProps[i]
      hostPatchProp(el, key, oldProps[key], newProps[key])
    }
  } else {
    // Full props diff (медленный путь)
    patchProps(el, n2, oldProps, newProps, parentComponent, parentSuspense, isSVG)
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **isSameVNodeType:** Функция проверяет `n1.type === n2.type` и `n1.key === n2.key`. Если ключи или типы разные, Vue даже не пытается обновить узел. Он удаляет старый (Unmount) и создает новый (Mount). Это объясняет, почему изменение `key` на компоненте (паттерн `key-changing`) принудительно заставляет его пересоздаться, вызывая `onMounted` заново.
- **Оптимизация передачи `el`:** Во время фазы Patch рендерер не ищет элемент в DOM (`document.getElementById`). Он берет ссылку из `n1.el` и напрямую присваивает её `n2.el`. Это обеспечивает мгновенный доступ к нативному узлу O(1).
- **Разделение логики:** Функции вида `process*` (например `processElement`) служат чисто как if-else гейты для разделения потоков на Mount и Patch, что делает V8 JIT-оптимизации более предсказуемыми (каждая функция делает только одно действие, избегая мегаморфности).
