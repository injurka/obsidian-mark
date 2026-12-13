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

# Plugin System Internals

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Здесь — устройство исходников и ссылки на код.


## Концепция и Архитектура (Mental Model)

- **`app.use()` замкнут в `createAppAPI`**, реестр установленных плагинов — `WeakSet` (`installedPlugins`) в замыкании `createApp`, а не поле `AppContext`.
- **Три ветки по форме плагина:** объект с `install(app, ...options)` → `plugin.install(...)`; функция → `plugin(app, ...options)`; иначе `__DEV__ && warn`. В `WeakSet` плагин попадает **до** вызова `install` — защита от рекурсивной установки.
- **Дедупликация по ссылке** (`installedPlugins.has(plugin)`): один и тот же модуль, импортированный двумя путями, установится ровно один раз.
- **`use` всегда возвращает `app`** — чейнинг `createApp(App).use(router).use(store).mount('#app')`; ошибка внутри `install` не откатывает запись в `WeakSet`.
- **Уборка при размонтировании:** `app.onUnmount(cb)` складывает колбэки в `pluginCleanupFns` и выполняет их в `app.unmount()`; глобального `Vue.use` нет, поэтому несколько приложений на странице не делят ни плагины, ни их состояние.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["app.use(Plugin, ...options)"] --> B{Plugin установлен?}
    B -->|Да| C["Return app <br/>(Chainable)"]
    B -->|Нет| D[Добавить в Set<br/>installedPlugins]
    D --> E{typeof Plugin?}
    E -->|"Object с install()"| F["Вызов Plugin.install(app, ...options)"]
    E -->|Function| G["Вызов Plugin(app, ...options)"]
    F --> C
    G --> C
```

## Ссылки на исходный код (Source Code References)
- **Точка входа метода use:** `packages/runtime-core/src/apiCreateApp.ts`
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В реализации `createAppAPI` возвращается объект `app`, содержащий метод `use()`. Состояние установленных плагинов хранится в замыкании внутри объекта `Set`.

```typescript
// packages/runtime-core/src/apiCreateApp.ts

export function createAppAPI<HostElement>(
  render: RootRenderFunction<HostElement>,
  hydrate?: RootHydrateFunction
): CreateAppFunction<HostElement> {
  return function createApp(rootComponent, rootProps = null) {
    const context = createAppContext()
    
    // Set для отслеживания установленных плагинов (дедупликация)
    const installedPlugins = new WeakSet() // В реальности используется Set, так как плагины могут быть не только объектами, но в более ранних версиях Vue 3 это был Set.
    // Начиная с определенных версий используется Set(). WeakSet не подходит, так как функция может быть GC.
    const installedPluginsSet = new Set() 

    const app: App = (context.app = {
      _uid: uid++,
      _component: rootComponent as ConcreteComponent,
      _props: rootProps,
      _container: null,
      _context: context,
      _instance: null,

      version,

      get config() {
        return context.config
      },

      use(plugin: Plugin, ...options: any[]) {
        if (installedPluginsSet.has(plugin)) {
          __DEV__ && warn(`Plugin has already been applied to target app.`)
        } else if (plugin && isFunction(plugin.install)) {
          installedPluginsSet.add(plugin)
          plugin.install(app, ...options)
        } else if (isFunction(plugin)) {
          installedPluginsSet.add(plugin)
          plugin(app, ...options)
        } else if (__DEV__) {
          warn(`A plugin must either be a function or an object with an "install" function.`)
        }
        return app // Поддержка чейнинга (app.use().use())
      },
      // ...
    })

    return app
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Дедупликация (Deduplication):** Использование `Set` (по ссылке на функцию или объект плагина) является критическим. Оно гарантирует, что даже если плагин-зависимость импортируется несколькими независимыми модулями и передается в `app.use()`, `install` будет вызван строго один раз.
- **Поддержка Чейнинга (Fluent Interface):** Метод `use` всегда возвращает инстанс `app`. Это классический паттерн проектирования, который улучшает Developer Experience (DX): `createApp(App).use(router).use(store).mount('#app')`.
- **Контроль утечек памяти:** Плагины хранятся в `Set` конкретного `app`. Когда приложение размонтируется (`app.unmount()`), инстанс `app` уничтожается, и Garbage Collector корректно очищает `Set`, так как глобальных ссылок на него не остается (в отличие от Vue 2).
