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

# useId() & SSR Stable IDs

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · useId.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/helpers/useId.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **`useId()`** берёт текущий instance, инкрементит его локальный счётчик `i.ids[0]` и склеивает `${prefix}-${i.uid}-${localId}`; локальный счётчик даёт разные id при нескольких вызовах в одном компоненте.
- **`prefix`** — `appContext.config.idPrefix` (по умолчанию `v`); нужен для изоляции нескольких приложений/микрофронтендов на одной странице.
- **В SSR `uid` не глобальный счётчик:** он выводится из позиции компонента в дереве (parentId + index), поэтому сервер и клиент воспроизводят один и тот же путь.
- **Инвариант:** порядок создания компонентов на сервере и клиенте идентичен; его нарушение даёт другие id → hydration mismatch на `id`/`for`/`aria-*`.

## Визуализация

```mermaid
flowchart TD
    subgraph SSR Server
        A[App Root] --> B["Component A: useId() -> 'v-0'"]
        A --> C["Component B: useId() -> 'v-1'"]
        B --> D["Component C: useId() -> 'v-0-0'"]
    end

    subgraph Client Hydration
        E[App Root] --> F["Component A: useId() -> 'v-0'"]
        E --> G["Component B: useId() -> 'v-1'"]
        F --> H["Component C: useId() -> 'v-0-0'"]
    end

    B -. match .-> F
    D -. match .-> H
```

## Списки исходного кода

- [`packages/runtime-core/src/helpers/useId.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/helpers/useId.ts) (Сам хук)
- [`packages/runtime-core/src/component.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts) (Связывание счетчика с инстансом компонента)
- [`packages/server-renderer/src/render.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/render.ts) (SSR имплементация генерации префикса)

## Разбор реализации

ID формируется на основе "пути" (положения) компонента в дереве и локального счетчика внутри самого компонента.

```typescript
// packages/runtime-core/src/helpers/useId.ts (упрощенная суть)

export function useId(): string {
  const i = getCurrentInstance()
  if (!i) return ''

  // Каждый инстанс компонента имеет локальный счетчик (ids),
  // который увеличивается при каждом вызове useId() внутри него.
  // Это позволяет вызывать useId() несколько раз в одном компоненте.
  const localId = i.ids[0]++

  // app.config.idPrefix - опциональный префикс для изоляции микрофронтендов
  const prefix = i.appContext.config.idPrefix || 'v'

  // На сервере и клиенте структура дерева (порядок создания компонентов)
  // должна быть строго идентичной. i.uid - это уникальный id компонента,
  // но в SSR используется специальный tree-based id генератор, чтобы
  // uid компонента зависел от его предков.
  return `${prefix}-${i.uid}-${localId}`
}
```

Чтобы `i.uid` совпадал на сервере и клиенте, Vue использует детерминированный счетчик, привязанный к VNode дереву, а не глобальный `let uid = 0;`.
Во время SSR, родитель передает дочерним компонентам префикс, основанный на своем индексе.

```typescript
// В процессе рендеринга потомков (очень упрощенно):
function renderChild(vnode, index, parentId) {
   const childId = `${parentId}-${index}` // v-0-1, v-0-2 и т.д.
   vnode.component.uid = childId
}
```

## Оптимизации и Edge Cases

1.  **Асинхронные компоненты / Suspense:** Детерминированность ломается, если часть дерева грузится асинхронно или лениво, так как порядок разрешения промисов непредсказуем. Vue решает это, "бронируя" ID для `Suspense` границ, чтобы внутренности Suspense имели свой собственный изолированный неймспейс, не аффектя глобальный счетчик сиблингов (соседних компонентов).
2.  **Микрофронтенды:** Если на одной странице отрендерено несколько Vue-приложений, их ID могут пересекаться (у обоих будет `v-0-0`). Для этого предусмотрена конфигурация: `app.config.idPrefix = 'app1'`.

## Связанное

- [[Server-Side Rendering (SSR)]]
