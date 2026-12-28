---
type: internal
tags:
  - vue/internals
  - vue/internals/tracing
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Трассировка Hydration Mismatch

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · hydration.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- `hydrateNode(node, vnode, parentComponent)` идёт по VNode и реальному DOM параллельно и возвращает `node.nextSibling`.
- Проверки типа: `type === Text` → `node.nodeType !== 3` даёт mismatch; элемент → `nodeType !== 1` либо `tagName.toLowerCase() !== type.toLowerCase()`.
- Текстовое расхождение узел не рвёт: `warn` + `node.data = vnode.children`, структура сохраняется.
- `handleMismatch` под `__DEV__` пишет warning и ставит `ShapeFlags.HYDRATION_MISMATCH`; рендерер выбрасывает ветку и патчит её с нуля (fallback).
- Границы фрагментов и async-компонентов размечены комментариями `<!--[-->` / `<!--]-->`; минификация HTML на сервере/CDN ломает гидратацию целиком.
- При успехе `vnode.el = node` — VNode привязывается к серверному DOM, слушатели навешиваются без пересоздания узлов.

## 2. Визуализация (Mermaid)
```mermaid
sequenceDiagram
    participant HTML as Server HTML
    participant Vue as Client Runtime
    participant Node as DOM Node

    Vue->>HTML: render(vnode, rootContainer)
    Vue->>Node: hydrateNode(node, vnode)
    alt Совпадение (Match)
        Vue->>Node: Привязка событий, обновление ссылок
        Vue->>Vue: Переход к следующему узлу (node.nextSibling)
    else Несовпадение (Mismatch - e.g. text diff or wrong tag)
        Vue-->>Console: 🚨 Hydration Mismatch Warning (DEV)
        Vue->>Node: Выброс узла
        Vue->>Vue: Fallback: полный клиентский патчинг (patch)
        Vue->>Node: Замена узла на сгенерированный
    end
```

## 3. Ссылки на исходный код (Source Code References)
- Логика гидратации: [`packages/runtime-core/src/hydration.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hydration.ts)
- Обработка Mismatch: функции `hasMismatch`, `handleMismatch` внутри `hydration.ts`
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Точка входа для гидратации находится в `runtime-core`. Она обходит VNode дерево и параллельно обходит реальный DOM.

```typescript
// packages/runtime-core/src/hydration.ts
function hydrateNode(node: Node, vnode: VNode, parentComponent: ComponentInternalInstance | null, ...): Node | null {
  const type = vnode.type
  // 1. Сравнение ожидаемого типа узла и реального HTML-тега
  if (type === Text) {
    if (node.nodeType !== 3 /* TEXT_NODE */) {
      // 2. Mismatch детектирован
      handleMismatch(node, vnode, ...)
      return null
    }
    // Если текст не совпадает, обновляем его, но продолжаем гидратацию
    if ((node as Text).data !== vnode.children) {
      warn(`Hydration text mismatch: ...`)
      ;(node as Text).data = vnode.children as string
    }
  } else if (vnode.shapeFlag & ShapeFlags.ELEMENT) {
    if (node.nodeType !== 1 /* ELEMENT_NODE */ || (node as Element).tagName.toLowerCase() !== (type as string).toLowerCase()) {
      handleMismatch(node, vnode, ...)
      return null
    }
    // 3. Рекурсивная гидратация детей
    hydrateChildren(node, vnode, parentComponent)
  }

  // Привязываем VNode к реальному DOM элементу
  vnode.el = node
  return node.nextSibling
}
```
Если возникает Mismatch, вызывается `handleMismatch`:
```typescript
function handleMismatch(node: Node, vnode: VNode, ...) {
  if (__DEV__) {
    warn(`Hydration node mismatch: ...`)
  }
  // Сигнализируем рендереру, что нужно выбросить эту ветку и отрендерить с нуля
  // Это fallback механизм
  vnode.shapeFlag |= ShapeFlags.HYDRATION_MISMATCH
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Текстовые несовпадения (Text Mismatches):** Если не совпадает только текстовое содержимое (например, сервер отрендерил дату, а клиент сгенерировал её в другой таймзоне), Vue просто обновляет текст в DOM-узле (`node.data = newText`), не разрушая сам узел. Это важная оптимизация, сохраняющая структуру.
- **Комментарии как маркеры:** В SSR Vue генерирует специальные HTML-комментарии (например, `<!--[-->` и `<!--]-->`) для оборачивания фрагментов (`<template>`) или асинхронных компонентов. Гидрататор опирается на эти комментарии для правильного понимания границ узлов. Если минификатор HTML (на сервере или CDN) удалит эти комментарии, гидратация сломается полностью, вызвав массивный Mismatch.
- **Client-Only Fallback:** Для компонентов, которые гарантированно дадут Mismatch (например, зависящие от `window.innerWidth`), Vue предоставляет механизм `<ClientOnly>` (в Nuxt) или ручное монтирование через проверку `onMounted`, что исключает узел из SSR и откладывает его рендер на клиент.
