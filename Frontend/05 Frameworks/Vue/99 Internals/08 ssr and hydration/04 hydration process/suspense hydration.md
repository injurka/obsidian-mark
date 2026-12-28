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

# Suspense Hydration

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · Suspense.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Suspense.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **`SuspenseImpl.hydrate`** создаёт boundary и ставит `suspense.isHydrating = true` — флаг подавляет показ fallback, пока идёт гидратация.
- **Default-слот** рендерится в `defaultSubTree`; если async `setup()` вернул Promise, появляется `suspense.pendingBranch`, и серверный DOM **не удаляется** — гидратация подвешивается на `suspense.deps`.
- **После резолва** `hydrateNode(domNode, defaultSubTree, context)` оживляет уже существующий DOM, и только затем сбрасывается `isHydrating = false`.
- **Инвариант:** при первичной гидратации fallback не показывается никогда; синхронный случай гидратируется сразу, без ожидания.

## Визуализация

```mermaid
sequenceDiagram
    participant DOM as Server Rendered DOM
    participant Suspense as <Suspense>
    participant AsyncComp as Async Component (async setup)
    participant Hydration as Hydrator

    Hydration->>Suspense: hydrateNode()
    Suspense->>Suspense: Enter 'hydrating' state
    Suspense->>AsyncComp: Initialize component
    AsyncComp->>AsyncComp: Execute async setup()
    AsyncComp-->>Suspense: Returns Promise

    Note over Suspense,DOM: DOM remains intact (No Fallback shown!)

    Suspense->>Hydration: Return nextSibling (skip children for now)

    AsyncComp->>AsyncComp: Promise Resolves (Data ready)
    AsyncComp-->>Suspense: Trigger patch
    Suspense->>Suspense: Resume Hydration of subtree
    Suspense->>DOM: Bind events to existing DOM
```

## Списки исходного кода

- [`packages/runtime-core/src/components/Suspense.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Suspense.ts) (SSR и гидратация логика)
- [`packages/runtime-core/src/hydration.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts)

## Разбор реализации

Suspense содержит специальный флаг состояния гидратации.

```typescript
// packages/runtime-core/src/components/Suspense.ts (упрощенно)

export const SuspenseImpl = {
  hydrate(vnode, domNode, context) {
    const suspense = vnode.suspense = createSuspenseBoundary(vnode)

    // Помечаем, что Suspense находится в процессе гидратации.
    // Это предотвращает показ fallback контента.
    suspense.isHydrating = true

    // Запускаем рендеринг default слота (где лежат async компоненты)
    const defaultSubTree = renderDefaultSlot()

    if (suspense.pendingBranch) {
      // Async setup вернул Promise.
      // Мы НЕ удаляем DOM сервера. Мы ждем.
      suspense.deps.then(() => {
        // Когда данные загружены, возобновляем гидратацию именно этого поддерева
        hydrateNode(domNode, defaultSubTree, context)
        suspense.isHydrating = false
      })
    } else {
      // Все синхронно, гидратируем сразу
      hydrateNode(domNode, defaultSubTree, context)
    }
  }
}
```

## Оптимизации и Edge Cases

1.  **State Transfer (Nuxt / Vue SSR):** Чтобы `async setup()` резолвился мгновенно на клиенте и не делал повторный HTTP-запрос к API, сервер сериализует результат запроса в `window.__INITIAL_STATE__`. Клиентский код при вызове `fetch` проверяет этот кэш. Таким образом, Promise внутри Suspense резолвится в том же тике (microtask), и гидратация проходит гладко.
2.  **Hydration Mismatch внутри Suspense:** Если во время отложенной гидратации происходит mismatch, Vue выбрасывает ошибку, откатывает Suspense до чистого состояния, удаляет серверный DOM и рендерит fallback, а затем заново отрисовывает default контент.
3.  **Вложенные Suspense:** Vue поддерживает оркестрацию нескольких Suspense. Родительский Suspense будет ждать резолва всех дочерних Suspense границ, координируя процесс гидратации сверху вниз, чтобы избежать промежуточных перерисовок интерфейса.

## Связанное

- [[Server-Side Rendering (SSR)]]
