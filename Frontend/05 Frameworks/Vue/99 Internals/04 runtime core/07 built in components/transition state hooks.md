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

# Transition State Hooks

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · BaseTransition.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/BaseTransition.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`BaseTransition` — компонент-обёртка с `setup()`**, возвращающим render-функцию: своего DOM не рендерит, берёт единственного ребёнка из слота и навешивает на его VNode объект `transition` (`setTransitionHooks`).
- **`vnode.transition = { beforeEnter, enter, leave, afterLeave, ... }`** — рендерер вызывает эти хуки из `mountElement`/`unmount` через `resolveTransitionHooks` и о CSS не знает ничего.
- **`mode="out-in"`:** `state.isLeaving = true`, вместо ребёнка возвращается `emptyPlaceholder(child)`, а `afterLeave` уходящего сбрасывает флаг и вызывает `instance.update()` — только тогда монтируется новый ребёнок.
- **`getTransitionRawChildren`** разворачивает `Fragment`/`Comment` и отбрасывает пустые узлы — у Transition должен остаться ровно один реальный ребёнок.
- **`leave`/`afterLeave` ставятся в post-flush** (`queuePostRenderEffect`), чтобы анимация начиналась после DOM-обновления; `appear` включает те же хуки на первом монтировании.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant Rn as Renderer
    participant VN as VNode
    participant Tr as Transition
    participant DM as DOM
    Note over Rn, DM: ENTER: монтирование
    Rn->>Tr: render()
    Tr->>VN: хуки beforeMount, mounted
    Rn->>VN: mountElement()
    VN->>Tr: onVnodeBeforeMount
    Tr->>DM: классы v-enter-from, active
    Rn->>DM: appendChild
    VN->>Tr: onVnodeMounted
    Tr->>DM: снять v-enter-from<br/>включить v-enter-to
    Note over Rn, DM: LEAVE: размонтирование
    Rn->>VN: unmount()
    VN->>Tr: onVnodeBeforeUnmount
    Tr->>DM: классы v-leave-from, active
    Tr->>Rn: стоп стандартного удаления
    Note over Tr, DM: идёт анимация
    DM-->>Tr: transitionend
    Tr->>DM: снять v-leave-to, v-leave-active
    Tr->>Rn: performRemove()
```

## Ссылки на исходный код (Source Code References)
- **Базовый класс:** [`packages/runtime-core/src/components/BaseTransition.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/BaseTransition.ts) (Core логика хуков)
- **DOM Имплементация:** [`packages/runtime-dom/src/components/Transition.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/components/Transition.ts) (CSS классы и события)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В `runtime-core` реализован `BaseTransition`. Это State-less компонент. Его задача — просто прокинуть хуки внутрь `vnode`.

```typescript
// packages/runtime-core/src/components/BaseTransition.ts

export const BaseTransitionImpl = {
  name: `BaseTransition`,
  props: {
    mode: String,
    appear: Boolean,
    persisted: Boolean,
    // JS хуки (onEnter, onLeave, etc)
    onBeforeEnter: Function,
    onEnter: Function,
    onLeave: Function,
    // ...
  },

  setup(props, { slots }) {
    const instance = currentInstance!
    const state = useTransitionState() // Локальный стейт транзиции

    return () => {
      const children = slots.default && slots.default()
      const child = children[0] // Transition работает только с 1 рутовым элементом

      // Ключевой момент: Инъекция Transition Hooks (Hooks Injection)
      // Мы мутируем VNode дочернего элемента, добавляя ему методы,
      // которые рендерер вызовет во время mount/unmount
      const hooks: TransitionHooks = resolveTransitionHooks(
        child,
        props,
        state,
        instance
      )
      setTransitionHooks(child, hooks)

      return child
    }
  }
}

export function resolveTransitionHooks(vnode, props, state, instance): TransitionHooks {
  return {
    // Вызывается перед вставкой в DOM
    beforeEnter(el) {
      if (props.onBeforeEnter) props.onBeforeEnter(el)
      // runtime-dom реализация добавит здесь 'v-enter-from' классы
    },

    // Вызывается после вставки в DOM
    enter(el) {
      if (props.onEnter) {
        props.onEnter(el, () => { /* done callback */ })
      }
      // Ожидание transitionend...
    },

    // ВМЕШАТЕЛЬСТВО В UNMOUNT!
    leave(el, remove) { // remove - это функция hostRemove(el) из рендерера!
      const performRemove = () => {
        remove() // Мы вызываем реальное удаление только когда решим сами!
        if (props.onAfterLeave) props.onAfterLeave(el)
      }

      if (props.onLeave) {
        // JS Transition: вызываем callback
        props.onLeave(el, performRemove)
      } else {
        // CSS Transition: навешиваем классы и ждем события
        // (логика делегируется в runtime-dom, но в итоге вызовется performRemove)
      }
    }
  }
}
```

Внутри `renderer.ts` при размонтировании есть проверка:
```typescript
// renderer.ts -> unmount()
const performRemove = () => hostRemove(vnode.el)

if (shapeFlag & ShapeFlags.ELEMENT && vnode.transition) {
  // Если у узла есть вшитые хуки транзиции, передаем контроль ей!
  vnode.transition.leave(vnode.el, performRemove)
} else {
  performRemove() // Обычное синхронное удаление
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Отделение Core от DOM:** Самая красивая часть архитектуры — это `BaseTransition`. В `runtime-core` нет ни слова про CSS-классы, `requestAnimationFrame` или `transitionend`. `runtime-core` просто реализует механизм "Захвата управления" (Inversion of Control) через хуки. А уже пакет `runtime-dom` экспортирует компонент `<Transition>`, который наследует `BaseTransition` и передает туда логику работы с классами (`v-enter-active`). Это позволяет использовать `<Transition>` даже в Canvas (где вы делаете JS-анимацию координат).
- **Режим Out-in (Modes):** Пропс `mode="out-in"` заставляет фреймворк подождать окончания анимации `Leave` старого компонента перед тем, как запустить анимацию `Enter` нового. Это достигается за счет сохранения `pending` (ожидающего) VNode в стейте Transition. `BaseTransition` перехватывает Mount нового элемента и блокирует его рендеринг, пока колбэк `onLeave` старого не завершится.
- **Forced Reflow (Hack):** Чтобы CSS транзиции сработали (переход от `v-enter-from` к `v-enter-to`), браузеру нужно принудительно пересчитать стили. В пакете `runtime-dom` вы найдете грязный, но необходимый хак: `document.body.offsetHeight`. Чтение этого свойства заставляет браузер синхронно применить стили `v-enter-from` перед тем, как скрипт добавит `v-enter-to` на следующем фрейме (через `requestAnimationFrame`).
