---
type: note
tags:
  - vue/core
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Приложение Vue и createApp

`createApp` создаёт изолированный экземпляр приложения: со своим деревом компонентов, глобальными компонентами, директивами, плагинами, `provide` и обработчиками ошибок. Это не «точка входа Vue», а фабрика контекста — на одной странице их может быть несколько, и они друг о друге не знают.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode, `createVaporApp`).

## Создание и монтирование

```ts
// main.ts
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { createPinia } from 'pinia'
import './assets/main.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// Ждём разрешения начального маршрута, чтобы первый рендер совпал с URL
router.isReady().then(() => app.mount('#app'))
```

```ts
// Сигнатуры
createApp(rootComponent: Component, rootProps?: Record<string, unknown>): App
app.mount(el: Element | string): ComponentPublicInstance
app.use(plugin: Plugin, ...options: unknown[]): this
app.provide<T>(key: InjectionKey<T> | string, value: T): this
```

`app.mount('#app')` **заменяет** содержимое контейнера отрендеренным деревом. Если в контейнере была серверная разметка, она будет стёрта и создана заново — для гидратации нужен `createSSRApp`. `rootProps` из `createApp(App, { userId: 1 })` попадают в пропы корневого компонента.

## Корневой компонент

Корень — обычный компонент. Никаких особых требований к нему нет, кроме одного: он должен рендерить **один** корневой узел или фрагмент (Vue 3 поддерживает несколько корневых узлов, но для `<Transition>` и наследуемых атрибутов один корень проще).

```vue
<!-- App.vue -->
<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <RouterView />
</template>
```

Всё, что должно быть доступно каждому компоненту — роутер, стор, i18n, UI-кит — подключается к `app`, а не импортируется в каждый файл.

## app.config

```ts
app.config.errorHandler = (err, instance, info) => {
  // info: 'render' | 'setup' | 'watcher' | 'event handler' | ...
  reportToSentry(err, { component: instance?.$options.name, info })
}

app.config.warnHandler = (msg, instance, trace) => {
  // только dev: перехват предупреждений Vue
  console.warn('[vue]', msg, trace)
}

app.config.performance = import.meta.env.DEV
app.config.idPrefix = 'shop'
app.config.compilerOptions.isCustomElement = (tag) => tag.startsWith('my-')
```

> [!warning] `globalProperties` не работает в Vapor Mode. Для прикладного кода это антипаттерн в любом случае: неявные зависимости и никакой типизации. Используйте `provide`/`inject` или composables.

## Плагины: app.use

Плагин — функция или объект с `install`. Vue запоминает установленные плагины и не устанавливает один и тот же объект дважды.

```ts
import type { App, Plugin } from 'vue'

const analytics: Plugin<[{ endpoint: string }]> = {
  install(app: App, { endpoint }) {
    const send = (event: string) =>
      void fetch(endpoint, { method: 'POST', body: JSON.stringify({ event }) })
    app.provide('analytics', { send })
  },
}

app.use(analytics, { endpoint: '/api/events' })
```

Порядок `app.use` важен: плагин может зависеть от `provide` предыдущего. Роутер и Pinia ставьте до плагинов, которые читают маршрут или стор.

## provide на уровне приложения

`app.provide` — тот же механизм, что и `provide()` в компоненте, но корень — приложение. Значение доступно в любом компоненте, включая те, что смонтированы позже.

```ts
// main.ts
import { createApp, ref } from 'vue'
import { appConfigKey } from './injection-keys'
const app = createApp(App)
app.provide(appConfigKey, { apiBase: '/api', theme: ref<'light' | 'dark'>('light') })
```

```ts
// injection-keys.ts
import type { InjectionKey, Ref } from 'vue'

export interface AppConfig {
  apiBase: string
  theme: Ref<'light' | 'dark'>
}

export const appConfigKey: InjectionKey<AppConfig> = Symbol('app-config')
```

```ts
// в компоненте
import { inject } from 'vue'
import { appConfigKey } from '@/injection-keys'

const config = inject(appConfigKey, null)
if (!config) throw new Error('AppConfig не предоставлен')
```

`provide` не делает значение реактивным: передавайте `ref`/`reactive`, если нужна реакция на изменения. Подробнее — [[Dependency Injection (Provide, Inject Pattern)]].

## Несколько экземпляров приложения

Каждый `createApp` изолирован: свои глобальные компоненты, директивы, `provide`, `config`. Это используют для:

- **микрофронтендов** — каждая команда монтирует свой root в свой контейнер;
- **встраиваемых виджетов** — калькулятор, чат, форма на чужой странице;
- **постепенной миграции** — Vue-остров внутри legacy-страницы.

```ts
const widget = createApp(PriceWidget, { sku: 'A-1' })
widget.config.idPrefix = 'widget'
widget.mount('#price-widget')
```

> [!tip] Если приложений несколько, задайте каждому `app.config.idPrefix` — иначе `useId()` (3.5+) выдаст одинаковые id в разных деревьях.

## Почему один корень на страницу

- **Глобальная конфигурация дублируется.** `errorHandler`, плагины, UI-кит придётся настраивать в каждом приложении.
- **Общий стейт не шарится.** Два приложения не видят `provide` друг друга; общаться придётся через события/DOM/внешний стор.
- **Роутер один.** Два экземпляра Vue Router на странице конфликтуют за history.

Правило: **одно приложение — один корень**, а изоляция достигается компонентами, а не вторым `createApp`. Второй экземпляр — только для настоящей изоляции (чужой хост, независимый деплой).

## Порядок инициализации

```ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'

const app = createApp(App)

// 1. Стор — до роутера: гарды и компоненты уже могут его использовать
app.use(createPinia())
// 2. Роутер
app.use(router)
// 3. Обработчик ошибок — до mount, чтобы поймать ошибки первого рендера
app.config.errorHandler = (err, _instance, info) => console.error('[app]', info, err)

// 4. Ожидание начальной навигации, затем монтирование
await router.isReady()
app.mount('#app')
```

Почему `await router.isReady()`:

- начальный маршрут резолвится асинхронно (ленивые компоненты, `beforeEnter`, загрузка данных);
- без ожидания первый рендер покажет «пустой» layout и мигнёт контентом;
- в SSR это обязательный шаг, иначе гидратация получит другое дерево.

`app.mount()` можно вызывать и без ожидания — приложение отрендерит текущее состояние роутера. Для SPA это допустимо, для SSR/SSG — нет.

Схема: порядок инициализации приложения — от фабрики контекста до первого рендера.

```mermaid
flowchart TD
  A["createApp(App, rootProps)"] --> B["Изолированный контекст: плагины, provide, config"]
  B --> C["app.use(createPinia())"]
  C --> D["app.use(router)"]
  D --> E["app.config.errorHandler до mount"]
  E --> F["await router.isReady()"]
  F --> G["app.mount(container)"]
  G --> H["render корневого компонента в VNode"]
  H --> I["Создание DOM, замена содержимого контейнера"]
```

## createSSRApp
```ts
import { createSSRApp } from 'vue'
import App from './App.vue'

const app = createSSRApp(App)
app.mount('#app') // не создаёт DOM заново, а гидратирует существующий
```

`createSSRApp` включает режим гидратации: Vue сопоставляет VNode-дерево с серверной разметкой и навешивает обработчики вместо пересоздания узлов. Требования:

- серверная и клиентская разметка должны совпадать (иначе — hydration mismatch);
- на сервере используется `renderToString`/`renderToStream`, а не `createApp().mount()`, и динамические данные (даты, `Math.random`, `window`) дают одинаковый результат на обеих сторонах.

Расхождения и способы их лечить — [[Hydration Mismatches (Debugging)]], сам процесс — [[Server-Side Rendering (SSR)]].

## Связанное

[[Plugin Architecture (Vue)]] · [[Error Handling (onErrorCaptured & app.config)]] · [[Dependency Injection (Provide, Inject Pattern)]] · [[Router Setup & createRouter]] · [[Server-Side Rendering (SSR)]]
