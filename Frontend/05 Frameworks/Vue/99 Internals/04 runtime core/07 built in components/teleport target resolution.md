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

# Teleport Target Resolution

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · Teleport.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Teleport.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`TeleportImpl` — объект с методами `process`, `remove`, `move`, `hydrate`**, диспетчеризация в `patch` по `shapeFlag & ShapeFlags.TELEPORT`.
- **`resolveTarget(props, querySelector)`** вычисляет `target` при mount и при смене `to`: строка → `querySelector`, элемент → как есть; `null` → dev-warning и монтирование в текущий `container`.
- **Два anchor'а:** `targetAnchor` (в целевом контейнере) и `mainAnchor` (на месте объявления, `vnode.anchor`). `patch` при неизменном `target` патчит детей прямо в `target`; при смене `to` `moveTeleport` переносит детей вместе с `targetAnchor` в новый контейнер.
- **`disabled`** переключает на инлайн-режим: `currentAnchor = mainAnchor`, и дети монтируются/переносятся к месту объявления, а не в `target`.
- **SSR:** серверный рендерер складывает содержимое в `ssrContext.teleports[target]`, а на клиенте `hydrate` ищет маркеры `<!--teleport start-->` / `<!--teleport end-->`.

## Визуализация (Mermaid)

```mermaid
flowchart LR
    subgraph Logical Tree ["Logical Tree (Vue)"]
        Root --> App
        App --> Header
        App --> Main
        Main --> Modal(Teleport)
        Modal -. "vnode.children" .-> ModalContent[Dialog]
    end

    subgraph Physical Tree ["Physical Tree (DOM)"]
        body --> div#app
        div#app --> div_header[div header]
        div#app --> div_main[div main]

        body --> div_modal[div#modal-target]
        div_modal --> DOM_Dialog[Dialog]
    end

    Modal -->|1. Resolve target '#modal-target'| div_modal
    Modal -->|2. Mount children in target| DOM_Dialog
```

## Ссылки на исходный код (Source Code References)
- **Реализация Teleport:** [`packages/runtime-core/src/components/Teleport.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Teleport.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В `runtime-core` `Teleport` — это не компонент (не функция `setup`), а специальный объект (Implementation Object) с методами `process`, `remove` и `move`. Рендерер при виде `ShapeFlags.TELEPORT` вызывает `process`.

```typescript
// packages/runtime-core/src/components/Teleport.ts

export const TeleportImpl = {
  __isTeleport: true,

  process(n1, n2, container, anchor, parentComponent, parentSuspense, isSVG, ...) {
    const { mc: mountChildren, pc: patchChildren, o: { insert, querySelector, createText, createComment } } = internals

    // 1. Создаем "Якорь" (Anchor) в оригинальном месте.
    // Teleport всегда оставляет комментарий в том месте дерева, где он был объявлен
    // Это нужно, чтобы знать позицию при размонтировании.
    const placeholder = (n2.el = __DEV__ ? createComment('teleport start') : createText(''))
    const mainAnchor = (n2.anchor = __DEV__ ? createComment('teleport end') : createText(''))
    insert(placeholder, container, anchor)
    insert(mainAnchor, container, anchor)

    // 2. Резолвинг Target-а
    const targetSelector = n2.props && n2.props.to
    let target = null

    if (isString(targetSelector)) {
      // Использование DOM API через nodeOps
      target = querySelector(targetSelector)
    } else {
      // target может быть передан как прямой DOM Element
      target = targetSelector
    }

    n2.target = target

    // 3. Mount или Patch
    if (n1 == null) {
      // Mount: вставляем дочерние VNodes ВНУТРЬ нового target контейнера!
      if (target) {
        mountChildren(n2.children, target, null, parentComponent, parentSuspense, isSVG)
      }
    } else {
      // Patch фаза
      if (n2.props.disabled) {
        // Если disabled=true, рендерим на старом месте (fallback to inline)
      } else {
        patchChildren(n1, n2, target, null, parentComponent, parentSuspense, isSVG)

        // Перемещение (Moving). Если пропс `to` изменился (#modal -> #body)
        if (n2.props.to !== n1.props.to) {
          const nextTarget = (n2.target = querySelector(n2.props.to))
          if (nextTarget) {
            // Переносим существующие DOM элементы в новый контейнер
            moveTeleport(n2, nextTarget, null, internals)
          }
        }
      }
    }
  },

  remove(vnode, parentComponent, parentSuspense, optimized) {
    const { um: unmount, o: { remove: hostRemove } } = internals
    // При удалении Teleport, мы должны:
    // 1. Удалить детей из удаленного target контейнера
    if (vnode.target) {
      unmountChildren(vnode.children, parentComponent, parentSuspense)
    }
    // 2. Удалить якоря из оригинального контейнера
    hostRemove(vnode.el)
    hostRemove(vnode.anchor)
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Проблема Порядка Монтирования:** `querySelector` вызывается в момент монтирования компонента. Но если вы делаете `<Teleport to="#footer">`, а сам `<div id="footer">` находится *ниже* по дереву шаблонов и еще не смонтирован (не существует в DOM)? Vue выбросит warning, а Teleport сломается (target is null). Поэтому целевой контейнер должен быть либо вне Vue-приложения (в `index.html`), либо гарантированно смонтирован раньше (через `v-if` или порядок в шаблоне).
- **Disabled State:** Пропс `disabled` позволяет Teleport-у работать как обычный `<div>`, рендеря контент инлайн (по месту объявления). При динамическом переключении `disabled: false -> true`, Vue извлекает DOM-узлы из `target` и переносит их (move) обратно к оригинальному `anchor` (якорю) в главном приложении.
- **SSR Hydration:** Teleport создает огромные сложности для SSR. На сервере нет `document.querySelector`. Серверный рендерер собирает контент всех Teleports в специальный объект (буфер). В клиентском HTML контент телепортов вставляется в конец `<body>`, а на месте объявления оставляются маркеры `<!--teleport start-->`. Во время гидратации клиент "забирает" эти элементы из `<body>` и привязывает к ним VNode.
