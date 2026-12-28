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

# Mismatch Recovery Strategy

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · hydration.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **Проверка соответствия** (`checkNodeMatch`: тип/тег/комментарий/ключ) выполняется прямо в цикле `hydrateNode`/`hydrateChildren`; провал уводит в `handleMismatch`.
- **Стратегия — «клиент всегда прав»:** серверный DOM в точке ошибки отбрасывается, а не подстраивается под клиента. В DEV печатается `console.warn` с `vnode.type` против `node.nodeName`.
- **Механика восстановления:** `vnode.shapeFlag |= ShapeFlags.MISMATCHED`, затем `patch(null, vnode, node.parentNode, node)` — обычный клиентский mount поверх старого узла.
- **Обход продолжается** с `node.nextSibling`, поэтому mismatch локализован; цена — потеря состояния и слушателей этого поддерева и лишний DOM-мусор.

## Визуализация

```mermaid
stateDiagram-v2
    [*] --> HydrateNode: Expecting <div>
    HydrateNode --> CheckDOM: DOM is <span>?

    CheckDOM --> Match: Yes (Match)
    Match --> ContinueHydration

    CheckDOM --> Mismatch: No (Mismatch)
    Mismatch --> LogWarning: DEV Hydration node mismatch
    Mismatch --> DiscardDOM: Remove invalid SSR DOM
    DiscardDOM --> PatchNode: Standard Client Mount/Patch
    PatchNode --> ContinueHydration
```

## Списки исходного кода

- [`packages/runtime-core/src/hydration.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts) (Функция `handleMismatch`)
- [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts)

## Разбор реализации

Ошибки маппинга отлавливаются прямо в цикле `hydrateNode` и `hydrateChildren`.

```typescript
// packages/runtime-core/src/hydration.ts (упрощенно)

function hydrateNode(node: Node, vnode: VNode) {
  // Проверка на совпадение
  const isMatch = checkNodeMatch(node, vnode)

  if (!isMatch) {
    return handleMismatch(node, vnode)
  }

  // ... успешная гидратация
}

function handleMismatch(node: Node, vnode: VNode) {
  if (__DEV__) {
    console.warn(`Hydration node mismatch:
      - Client vnode: ${vnode.type}
      - Server rendered DOM: ${node.nodeName}
    `)
  }

  // 1. Помечаем VNode, чтобы он отрендерился с нуля
  vnode.shapeFlag |= ShapeFlags.MISMATCHED

  // 2. Инициируем стандартный клиентский патчинг (mount) прямо поверх DOM
  // Vue заменит node на свежесозданный элемент из vnode
  patch(null, vnode, node.parentNode, node)

  // 3. Возвращаем следующий узел, чтобы продолжить процесс
  return node.nextSibling
}
```

## Оптимизации и Edge Cases

1.  **Текстовые узлы:** Текстовые мисматчи (дата/время) — самые частые. Если Vue видит, что ожидался текст `15:00`, а в DOM `12:00`, он не пересоздает весь элемент. Он просто делает `node.nodeValue = vnode.children` (patch текста) и идет дальше. Предупреждение в DEV все равно выводится.
2.  **Подавление Mismatch (v-data-allow-mismatch):** В Vue 3.4+ добавили механизм намеренного подавления предупреждений. Если вы *знаете*, что дата будет отличаться, вы можете добавить на элемент атрибут `data-allow-mismatch`. Компилятор сгенерирует флаг, и гидрататор молча исправит текст без вывода консольного warn'а.
3.  **Client-Only Components:** Лучшая стратегия "восстановления" — это избегать мисматчей. Использование компонентов-оберток `<ClientOnly>`, которые на сервере рендерят пустой `div` (или fallback), а на клиенте монтируют содержимое только после фазы mounted, полностью исключает эту проблему для браузерно-специфичного кода.

## Связанное

- [[Server-Side Rendering (SSR)]]
