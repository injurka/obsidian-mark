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
> Версия исходников · [Vue 3.5.47 · apiCreateApp.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`app.use()` замкнут в `createAppAPI`**, реестр установленных плагинов — `WeakSet` (`installedPlugins`) в замыкании `createApp`, а не поле `AppContext`.
- **Три ветки по форме плагина:** объект с `install(app, ...options)` → `plugin.install(...)`; функция → `plugin(app, ...options)`; иначе `__DEV__ && warn`. В `WeakSet` плагин попадает **до** вызова `install` — защита от рекурсивной установки.
- **Дедупликация по ссылке** (`installedPlugins.has(plugin)`): повторная передача того же объекта или функции в одно приложение не вызывает установку повторно. Два разных экземпляра плагина имеют разные ссылки.
- **При штатном завершении `use` возвращает `app`** — чейнинг `createApp(App).use(router).use(store).mount('#app')`; ошибка внутри `install` не откатывает запись в `WeakSet`.
- **Уборка при размонтировании:** `app.onUnmount(cb)` складывает колбэки в `pluginCleanupFns` и выполняет их в `app.unmount()`; глобального `Vue.use` нет, поэтому несколько приложений на странице не делят ни плагины, ни их состояние.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["app.use(Plugin, ...options)"] --> B{Plugin установлен?}
    B -->|Да| C["Return app <br/>(Chainable)"]
    B -->|Нет| D[Добавить в WeakSet<br/>installedPlugins]
    D --> E{typeof Plugin?}
    E -->|"Object с install()"| F["Вызов Plugin.install(app, ...options)"]
    E -->|Function| G["Вызов Plugin(app, ...options)"]
    F --> C
    G --> C
```

## Ссылки на исходный код (Source Code References)
- **Точка входа метода use:** [`packages/runtime-core/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В реализации `createAppAPI` возвращается объект `app`, содержащий метод `use()`. Состояние установленных плагинов хранится в замыкании внутри объекта `WeakSet`.

```typescript
// packages/runtime-core/src/apiCreateApp.ts

export function createAppAPI<HostElement>(
  render: RootRenderFunction<HostElement>,
  hydrate?: RootHydrateFunction
): CreateAppFunction<HostElement> {
  return function createApp(rootComponent, rootProps = null) {
    const context = createAppContext()

    const installedPlugins = new WeakSet()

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
        if (installedPlugins.has(plugin)) {
          __DEV__ && warn(`Plugin has already been applied to target app.`)
        } else if (plugin && isFunction(plugin.install)) {
          installedPlugins.add(plugin)
          plugin.install(app, ...options)
        } else if (isFunction(plugin)) {
          installedPlugins.add(plugin)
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

Проверка `installedPlugins.has(plugin)` использует идентичность ссылки в рамках конкретного приложения. Функции тоже могут быть ключами `WeakSet`. Если плагин создаётся фабрикой при каждом вызове, повторная установка всё ещё возможна.

Когда плагин создаёт таймеры или глобальные слушатели, зарегистрируй очистку через `app.onUnmount`. Использование `WeakSet` для реестра установок не снимает внешние подписки.
