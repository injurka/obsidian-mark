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

# Instance Creation Lifecycle

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · component.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`createComponentInstance(vnode, parent, suspense)` — фабрика плоского объекта**, не класс: `uid`, `vnode`, `type`, `parent`, `appContext`, `root`, `subTree`, `effect`, `update`, `job`, `scope`, `props`, `attrs`, `slots`, `refs`, `setupState`, `ctx`, `provides`, `proxy`, `exposed`, `exposeProxy`.
- **Наследование от родителя при создании:** `appContext: parent ? parent.appContext : vnode.appContext`, `provides: parent ? parent.provides : Object.create(appContext.provides)`, `root: parent ? parent.root : instance`.
- **`scope = new EffectScope(true)`** (detached) — контейнер, в который попадают все эффекты компонента.
- **Хуки — массивы в коротких полях** (`bm`, `m`, `bu`, `u`, `bum`, `um`, `a`, `da`, `act`): `onMounted` можно вызвать несколько раз, порядок регистрации сохраняется.
- **`setupComponent` = `initProps` → `initSlots` → `setupStatefulComponent`**, строго в этом порядке; `instance.ctx = { _: instance }` (в dev — `createDevRenderContext(instance)`) — база для `PublicInstanceProxyHandlers`.
- **Инвариант двусторонней связи:** `vnode.component === instance`, а `instance.vnode` — тот самый VNode, из которого инстанс создан.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Renderer: mountComponent] --> B[createComponentInstance"]
    B --> C[setupComponent]

    C --> D[initProps & initSlots]
    D --> E{"setup() существует?"}
    E -->|Да| F[setupStatefulComponent]
    F --> G["Вызов функции setup()"]
    G --> H{"Возврат setup()?"}
    H -->|Функция| I[Это render-функция]
    H -->|Объект| J["Это reactive state <br/> proxyRefs"]

    E -->|Нет| K[finishComponentSetup]
    I --> K
    J --> K

    K -->|Компиляция шаблона AOT/JIT| L[Установка instance.render]
    L --> M["setupRenderEffect <br/> (Начало реактивного цикла)"]
```

## Ссылки на исходный код (Source Code References)
- **Создание инстанса:** [`packages/runtime-core/src/component.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts) (функции `createComponentInstance`, `setupComponent`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Процесс начинается с инициализации структуры данных компонента.

```typescript
// packages/runtime-core/src/component.ts

export function createComponentInstance(
  vnode: VNode,
  parent: ComponentInternalInstance | null,
  suspense: SuspenseBoundary | null
) {
  const type = vnode.type as ComponentOptions

  // Ключевой объект: Внутренний контекст компонента.
  // Vue не использует классы (class VueComponent) ради tree-shaking и минификации!
  const instance: ComponentInternalInstance = {
    uid: uid++,
    vnode,
    type,
    parent,
    appContext: parent ? parent.appContext : vnode.appContext!,
    root: null!, // устанавливается позже
    next: null,
    subTree: null!, // результат render()
    effect: null!,
    update: null!, // функция перерендера
    scope: new EffectScope(true /* detached */),
    render: null,
    proxy: null,
    exposed: null,
    exposeProxy: null,
    withProxy: null,
    provides: parent ? parent.provides : Object.create(vnode.appContext!.provides),

    // State
    data: EMPTY_OBJ,
    props: EMPTY_OBJ,
    attrs: EMPTY_OBJ,
    slots: EMPTY_OBJ,
    refs: EMPTY_OBJ,
    setupState: EMPTY_OBJ,
    setupContext: null,

    // Lifecycle Hooks (Массивы, так как можно вызвать onMounted несколько раз)
    bm: null, // beforeMount
    m: null,  // mounted
    a: null,  // activated
    um: null, // unmounted
    // ...
  }

  // Установка root ссылки (удобно для глобальных проверок)
  instance.root = parent ? parent.root : instance
  instance.ctx = { _: instance }

  return instance
}
```

Далее вызывается `setupComponent`, где происходит наполнение этой "пустышки" данными.

```typescript
export function setupComponent(
  instance: ComponentInternalInstance,
  isSSR = false
) {
  const { props, children } = instance.vnode
  const isStateful = isStatefulComponent(instance)

  // 1. Инициализация Props, Attrs, Emits
  initProps(instance, props, isStateful, isSSR)

  // 2. Инициализация Слотов (разбор children на vnode слотов)
  initSlots(instance, children)

  // 3. Вызов setup()
  const setupResult = isStateful
    ? setupStatefulComponent(instance, isSSR)
    : undefined

  return setupResult
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Почему не Классы (Class vs Factory/Object)?** Во Vue 2 инстансы компонентов создавались через `new VueComponent()`. В Vue 3 от этого отказались в пользу фабрики `createComponentInstance`. Причина — минификация. Свойства классов в JavaScript (особенно в ES5) сложно минифицировать, так как их имена могут быть использованы динамически (`this['prop']`). Когда инстанс является просто объектом, компилятор типа Terser легко "манглит" свойства, сокращая вес бандла.
- **Tree-Shaking State:** Если вы не используете Options API (например `data()` или `methods()`), Vue 3 на этапе `setupStatefulComponent` не будет тянуть в бандл логику разрешения Options API, если стоит флаг `__VUE_OPTIONS_API__: false` (в конфигурации Vite/Webpack).
- **Global `currentInstance`:** Во время вызова `setup()` Vue устанавливает глобальную переменную `currentInstance = instance`. Именно поэтому Composition API хуки (`onMounted`, `provide`, `inject`) "знают", к какому компоненту они относятся, хотя вы не передаете им `this`! Как только `setup()` завершается, глобальная переменная сбрасывается.
