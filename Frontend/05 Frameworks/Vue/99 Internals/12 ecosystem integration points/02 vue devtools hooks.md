---
type: internal
tags:
  - vue/internals
  - vue/internals/ecosystem
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue DevTools (Standalone & Vite Plugin)]]"
---

# Внутренняя архитектура хуков Vue DevTools

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue DevTools (Standalone & Vite Plugin)]].
> Версия исходников · [Vue 3.5.47 · effect.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Логики DevTools в ядре нет: `setDevtoolsHook(hook, target)` пишет хук в модульную переменную `devtools`, каждый вызов начинается с `if (!devtools) return`.
- Контракт хука: `emit('app:init', app, app.version, { Fragment, Text, Comment, Static })`, `devtoolsComponentAdded(app, uid, parentUid, vnode)`, `devtoolsPerformUpdate`, события `emit`/`mount`/`unmount`.
- Вызовы вшиты в горячие точки жизненного цикла — в `mountComponent` после `setupComponent`, до `setupRenderEffect`.
- Всё обёрнуто в `__DEV__`; в prod-сборке ветки вырезаются rollup-replace (DCE) — нулевой оверхед.
- Асинхронный старт расширения: `app:init` уходит в буфер `__VUE_DEVTOOLS_GLOBAL_HOOK__`, DevTools проигрывает буфер и восстанавливает дерево.
- Источник событий dependency-трейсера — `onTrack`/`onTrigger` из [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts).

## 2. Визуализация (Mermaid)
```mermaid
sequenceDiagram
    participant Vue as Vue.js (runtime-core)
    participant Win as window.__VUE_DEVTOOLS_GLOBAL_HOOK__
    participant Ext as DevTools Extension

    Ext->>Win: Inject DevTools Hook Plugin
    Vue->>Win: devtoolsInitApp(app, version)
    Ext-->>Vue: Acknowledge

    Note over Vue, Ext: Component Lifecycle
    Vue->>Win: devtoolsComponentAdded(vnode)

    Note over Vue, Ext: Reactivity Tracker
    Vue->>Win: devtoolsPerformUpdate(component)
    Ext->>Vue: Request Component State
    Vue-->>Ext: Return serialized Proxy/Ref data
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/runtime-core/src/devtools.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/devtools.ts) (Обертки для отправки событий в DevTools)
- [`packages/runtime-core/src/component.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts) (Интеграция хуков `emit`, `mount`, `unmount` в жизненный цикл)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) (Трассировка зависимостей, onTrack/onTrigger)
- Канон: [[Vue Router 5]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
В ядре Vue все вызовы DevTools обернуты в флаг `__DEV__`. На продакшене сборщик (Vite/Rollup) через dead-code elimination (DCE) полностью вырезает этот код, чтобы обеспечить нулевой оверхед (zero-cost abstraction).

```typescript
// packages/runtime-core/src/devtools.ts (упрощенно)
export let devtools: DevtoolsHook

export function setDevtoolsHook(hook: DevtoolsHook, target: any) {
  devtools = hook
}

export function devtoolsComponentAdded(app: App, uid: number, parentUid: number, vnode: VNode) {
  if (!devtools) return
  // Эмитим событие в глобальный хук DevTools
  devtools.emit('app:init', app, app.version, {
    Fragment,
    Text,
    Comment,
    Static
  })
}
```

Внутри жизненного цикла компонента вызовы расставлены стратегически:
```typescript
// packages/runtime-core/src/renderer.ts (упрощенно - функция mountComponent)
const mountComponent: MountComponentFn = (initialVNode, container, anchor, parentComponent) => {
  const instance = createComponentInstance(initialVNode, parentComponent)

  setupComponent(instance)

  if (__DEV__) {
    // Регистрация компонента в дереве инспектора
    devtoolsComponentAdded(appContext.app, instance.uid, parent?.uid, instance.vnode)
  }

  setupRenderEffect(instance, initialVNode, container, anchor, ... )
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Асинхронная загрузка DevTools:** Расширение браузера может загрузиться позже, чем инициализируется Vue приложение. Vue решает это через паттерн "Buffer". Глобальный объект `__VUE_DEVTOOLS_GLOBAL_HOOK__` имеет буфер событий. Если приложение стартует раньше расширения, оно складывает события инициализации в буфер. Когда DevTools запускается, он "проигрывает" буфер, восстанавливая дерево компонентов.
- **Сериализация прокси:** Отправка реактивных объектов (Proxy) в изолированный мир DevTools (Content Script) требует осторожности. Vue DevTools обходит графы объектов, "распаковывая" Proxy и `ref`, преобразуя их в плоский JSON, заменяя циклические ссылки на маркеры, чтобы избежать `Maximum call stack size exceeded` при `postMessage`.
- **Производительность:** Чтобы не блокировать Main Thread при большом количестве обновлений (например, анимации), DevTools троттлит/дебаунсит события (batching) и запрашивает детальный стейт компонента *только* если этот компонент сейчас выделен (selected) в UI расширения.
