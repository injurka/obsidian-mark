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

# App Context

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · apiCreateApp.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`AppContext` — обычный объект из `createAppContext()`**, живёт в замыкании `createAppAPI`. Поля: `app` (обратная ссылка), `config`, `mixins`, `components`, `directives`, `provides`, `optionsCache`, `propsCache`, `emitsCache`.
- **Передача контекста — по ссылке через VNode.** `mount()` пишет `vnode.appContext = context`, а `createComponentInstance` копирует `parent.appContext` в каждый дочерний инстанс. Глобального мутабельного синглтона нет — изоляция приложений бесплатна.
- **`provides` создаётся через `Object.create(null)`** — нет унаследованных `toString`/`hasOwnProperty`, поэтому ключ-строка не может столкнуться с прототипом (защита от prototype pollution).
- **Три `WeakMap`-кэша на приложение** (`optionsCache`, `propsCache`, `emitsCache`): нормализация опций, props и emits выполняется один раз на *тип* компонента и переиспользуется всеми инстансами; `WeakMap` не удерживает тип живым.
- **`config` читается через геттер `app.config`** (`globalProperties`, `errorHandler`, `warnHandler`, `compilerOptions`, `optionMergeStrategies`, `isNativeTag`), а реестры `components`/`directives`/`mixins`/`provides` наполняются методами `app.component()`, `app.directive()`, `app.mixin()`, `app.provide()` — всё это поля одного и того же `AppContext`.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    C["createApp()"]
    C --> X["AppContext<br/>config · mixins · components · directives · provides"]
    C --> R["Корневой ComponentInstance"]
    R --> K["Дочерний ComponentInstance"]
    X --> R
    X --> K
```

## Ссылки на исходный код (Source Code References)
- **Создание контекста:** [`packages/runtime-core/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts)
- **Типизация:** [`packages/runtime-core/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts) (interface `AppContext`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Внутри ядра функция `createAppContext()` создает простую структуру данных — обычный объект, который будет прикреплен к корневому VNode перед монтированием.

```typescript
// packages/runtime-core/src/apiCreateApp.ts

export interface AppContext {
  app: App // Обратная ссылка на публичный API (app)
  config: AppConfig
  mixins: ComponentOptions[]
  components: Record<string, Component>
  directives: Record<string, Directive>
  provides: Record<string | symbol, any>
  // ...
}

export function createAppContext(): AppContext {
  return {
    app: null as any,
    config: {
      isNativeTag: NO,
      performance: false,
      globalProperties: {},
      optionMergeStrategies: {},
      errorHandler: undefined,
      warnHandler: undefined,
      compilerOptions: {}
    },
    mixins: [],
    components: {},
    directives: {},
    provides: Object.create(null), // Прототип null для безопасности (нет свойства toString и т.д.)
    optionsCache: new WeakMap(),
    propsCache: new WeakMap(),
    emitsCache: new WeakMap()
  }
}
```

Когда мы вызываем `mount()`, этот контекст внедряется в корневой VNode:
```typescript
const vnode = createVNode(rootComponent, rootProps)
// Привязываем контекст к корневому узлу
vnode.appContext = context
// Запускаем рендеринг
render(vnode, rootContainer, isSVG)
```
Затем, при создании каждого дочернего компонента (`createComponentInstance`), ссылка на `appContext` копируется из родительского компонента в дочерний.

## Оптимизации и Edge Cases (Подводные камни)

- **Кэширование (Caches):** В `AppContext` хранятся `WeakMap` для `optionsCache`, `propsCache` и `emitsCache`. Это позволяет ядру парсить опции компонента, пропсы и события только один раз при первом рендеринге компонента данного типа, а затем переиспользовать нормализованные данные для всех инстансов этого компонента в рамках приложения, экономя CPU. `WeakMap` используется для предотвращения утечек памяти (Memory Leaks), когда компонент удаляется.
- **Безопасность Provides:** `Object.create(null)` для `provides` используется повсеместно во внутренностях Vue. Это защищает от Prototype Pollution и коллизий ключей с методами прототипа Object (например, если кто-то сделает `app.provide('hasOwnProperty', true)`).
- **Изоляция:** Если вы монтируете несколько инстансов Vue на одной странице (например, независимые виджеты), их контексты полностью изолированы. Но если нужно пошарить данные между ними, придется выносить реактивное состояние (через `reactive`) в отдельный модуль.
