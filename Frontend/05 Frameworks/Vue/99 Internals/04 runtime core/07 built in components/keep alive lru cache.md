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

# KeepAlive LRU Cache

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · KeepAlive.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/KeepAlive.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`KeepAlive` — stateful-компонент с `setup()`**, возвращающий `() => current`; собственного DOM нет, рендерится `subTree` активного ребёнка.
- **Кэш — `Map<CacheKey, VNode>` (`cache`) плюс `Set<CacheKey>` (`keys`)**; `max` ограничивает размер, `pruneCacheEntry` удаляет VNode и вызывает `unmount` для вытеснённого инстанса.
- **LRU на порядке вставки `Set`:** `keys.delete(key); keys.add(key)` переносит ключ в конец за O(1), жертва — `keys.values().next().value` (голова), удаляется через `cache.delete`.
- **Перехват unmount в рендерере:** при `shapeFlag & COMPONENT_SHOULD_KEEP_ALIVE` вместо `unmount` вызывается `instance.ctx.deactivate(vnode)`; при повторном монтировании `COMPONENT_KEPT_ALIVE` → `activate`.
- **`storageContainer`** — хост-`createElement('div')` вне документа: DOM-узел сохраняет фокус и скролл, но не участвует в layout.
- **`include`/`exclude`** матчатся по `vnode.type.name` (с учётом `__name` из `defineComponent`).

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Пользователь переключает Табы <br/> TabA -> TabB] --> B["Renderer: unmount(TabA)"]

    B --> C{is KeepAlive?}
    C -->|Да| D["deactivate(TabA)"]
    D --> E[Move TabA.el -> Hidden Container]

    C -->|Нет| unmount[Standard unmount]

    E --> F["Renderer: mount(TabB)"]
    F --> G{Есть TabB в Кэше?}

    G -->|Да| H["activate(TabB)"]
    H --> I[Move TabB.el -> Real DOM container]
    H --> LRU[Обновить порядок LRU: TabB становится 'свежим']

    G -->|Нет| J["Standard mount(TabB)"]
    J --> K[Добавить TabB в Кэш]

    K --> M{Cache size > max?}
    M -->|Да| N[LRU: unmount самого 'старого' компонента из Кэша]
    M -->|Нет| O[Готово]
```

## Ссылки на исходный код (Source Code References)
- **Реализация KeepAlive:** [`packages/runtime-core/src/components/KeepAlive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/KeepAlive.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

`KeepAlive` реализован как обычный stateful компонент, но внутри `setup()` он напрямую манипулирует рендерером.

```typescript
// packages/runtime-core/src/components/KeepAlive.ts

export const KeepAliveImpl = {
  name: `KeepAlive`,
  // Компонент является 'абстрактным' (__isKeepAlive)
  __isKeepAlive: true,

  setup(props, { slots }) {
    const instance = currentInstance!
    const sharedContext = instance.ctx as KeepAliveContext

    // LRU Cache Структуры
    const cache: CacheKeyMap = new Map() // Кэш: Key -> VNode
    const keys: Set<CacheKey> = new Set() // Очередь LRU (Set сохраняет порядок вставки в JS!)

    let current: VNode | null = null

    // Перехват функций рендерера!
    sharedContext.activate = (vnode, container, anchor, isSVG, optimized) => {
      const instance = vnode.component!
      // Перемещение DOM узла из скрытого контейнера в реальный
      move(vnode, container, anchor, MoveType.ENTER, parentSuspense)
      // Вызов activated хуков
      queuePostRenderEffect(() => invokeArrayFns(instance.a!), parentSuspense)
    }

    sharedContext.deactivate = (vnode: VNode) => {
      const instance = vnode.component!
      // Перемещение в скрытый storage (storageContainer)
      move(vnode, storageContainer, null, MoveType.LEAVE, parentSuspense)
      // Вызов deactivated хуков
      queuePostRenderEffect(() => invokeArrayFns(instance.da!), parentSuspense)
    }

    return () => {
      if (!slots.default) return null

      const children = slots.default()
      const vnode = children[0] // KeepAlive кэширует только первый дочерний элемент

      const key = vnode.key == null ? vnode.type : vnode.key
      const cachedVNode = cache.get(key)

      if (cachedVNode) {
        // Компонент найден в кэше!
        vnode.el = cachedVNode.el
        vnode.component = cachedVNode.component

        // Магия LRU: удаляем ключ и вставляем в конец Set (помечаем как самый новый)
        keys.delete(key)
        keys.add(key)

        // Флаг для Renderer: НЕ монтировать, а активировать!
        vnode.shapeFlag |= ShapeFlags.COMPONENT_KEPT_ALIVE
      } else {
        // Новый компонент: добавляем в кэш
        keys.add(key)

        // Проверка лимита (LRU вытеснение)
        if (props.max && keys.size > parseInt(props.max as string, 10)) {
          // Самый первый элемент в Set — самый старый (Least Recently Used)
          const oldestKey = keys.values().next().value
          const oldestVNode = cache.get(oldestKey)
          // Физическое удаление старого инстанса
          unmount(oldestVNode)
          cache.delete(oldestKey)
          keys.delete(oldestKey)
        }
      }

      cache.set(key, vnode)
      // Флаг для Renderer: при unmount НЕ удалять, а деактивировать!
      vnode.shapeFlag |= ShapeFlags.COMPONENT_SHOULD_KEEP_ALIVE
      current = vnode
      return vnode
    }
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **LRU через `Set` (Hack):** В JavaScript структура данных `Set` (в отличие от обычных Object) сохраняет порядок вставки элементов. Когда мы делаем `keys.delete(key)` и затем сразу `keys.add(key)`, мы эффективно перемещаем ключ в самый конец очереди за O(1). Когда нам нужно удалить самый старый элемент, мы берем `keys.values().next().value` — это всегда первый вставленный элемент (голова очереди). Это гениальная и элегантная реализация LRU-алгоритма.
- **Взаимодействие с Renderer:** Ядро `runtime-core` (функции `patch` и `unmount`) имеет жестко закодированную поддержку `KeepAlive`. При `unmount`, если рендерер видит на узле `shapeFlag & ShapeFlags.COMPONENT_SHOULD_KEEP_ALIVE`, он пропускает стандартную логику уничтожения и вызывает `instance.ctx.deactivate(vnode)`. Это форма инверсии контроля (Inversion of Control).
- **Storage Container:** Деактивированный DOM-узел изымается из документа и помещается в `storageContainer`. В `runtime-dom` этим контейнером служит просто `document.createElement('div')` (который нигде не прикреплен к body). Это гарантирует, что кэшированные узлы не видны пользователю, не участвуют в layout-движке браузера, но сохраняют свое внутреннее состояние (например, фокус инпутов или позицию скролла).
