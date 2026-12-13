---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Plugin Architecture (Vue)

Плагин — это способ один раз подключить сквозную функциональность ко всему приложению: аналитику, i18n, UI-кит, директиву, сервис. Точка входа — `app.use(plugin, options)`, которая вызывает `install(app, options)` до монтирования.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc. В Vapor-режиме `app.config.globalProperties` недоступен — плагины должны использовать `app.provide`, если хотят работать в обоих режимах.

## Форма плагина

Плагин — объект с методом `install` или функция, которая используется как `install`.

```ts
// shared/analytics/plugin.ts
import type { App, InjectionKey } from 'vue'
import type { Router } from 'vue-router'
import { createAnalytics, type Analytics, type AnalyticsOptions } from './analytics'

export interface AnalyticsPluginOptions extends AnalyticsOptions {
  router?: Router
}

export const AnalyticsKey: InjectionKey<Analytics> = Symbol('analytics')

export const analyticsPlugin = {
  install(app: App, options: AnalyticsPluginOptions) {
    const analytics = createAnalytics(options)

    if (typeof window !== 'undefined') {
      analytics.page(window.location.pathname)
    }

    options.router?.afterEach((to) => {
      analytics.page(to.fullPath)
    })

    app.provide(AnalyticsKey, analytics)
  },
}
```

```ts
// shared/analytics/analytics.ts
export interface AnalyticsOptions {
  endpoint: string
  sampleRate?: number
}

export interface Analytics {
  page: (path: string) => void
  track: (event: string, payload?: Record<string, unknown>) => void
}

export function createAnalytics({ endpoint, sampleRate = 1 }: AnalyticsOptions): Analytics {
  function send(body: Record<string, unknown>) {
    if (Math.random() > sampleRate) return
    void fetch(endpoint, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  }

  return {
    page: (path) => send({ type: 'page', path }),
    track: (event, payload) => send({ type: 'event', event, payload }),
  }
}
```

Плагин не должен импортировать компоненты приложения: он либо самостоятельный пакет, либо живёт в `shared` и зависит только от `shared`.

## Что можно зарегистрировать

| API | Что делает | Ограничение |
|---|---|---|
| `app.provide(key, value)` | сервис для всех компонентов | не работает в шаблонах без `inject` |
| `app.component(name, comp)` | глобальный компонент | хуже tree-shaking, конфликты имён |
| `app.directive(name, directive)` | глобальная директива | в Vapor другой интерфейс директив |
| `app.config.globalProperties.$x` | свойство для Options API | не работает в Vapor, плохо типизируется |
| `app.mixin()` | примесь во все компоненты | устаревший подход, не рекомендуется |
| `app.config.errorHandler` | глобальный обработчик ошибок | перезаписывает предыдущий |

`app.use` идемпотентен: повторная установка того же объекта плагина игнорируется. Если нужны два независимых экземпляра, делайте фабрику, возвращающую новый объект.

## Порядок установки

```ts
// app/main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './providers/router'
import { i18n } from './providers/i18n'
import { analyticsPlugin } from '@/shared/analytics/plugin'

const app = createApp(App)

app.use(createPinia())     // стор нужен плагинам и гардам
app.use(i18n)              // переводы нужны до первого рендера
app.use(router)            // роутер до плагинов, которые вешают afterEach
app.use(analyticsPlugin, { endpoint: '/analytics', router, sampleRate: 0.5 })

app.mount('#app')
```

Правила:

1. Все `app.use` — **до** `app.mount`. Иначе первый рендер пройдёт без провайдеров и директив.
2. Сначала зависимости: Pinia и i18n до плагинов, которые читают стор или переводят сообщения.
3. Роутер до плагинов, которым нужен `router.afterEach` или навигация.
4. Ошибка внутри `install` не проходит через компонентный `errorHandler` — оборачивайте `bootstrap()` в `try/catch`, если плагин сторонний.

Схема: порядок установки и точки, куда плагин встраивается.

```mermaid
flowchart LR
  B["bootstrap"] --> P["app.use(pinia)"]
  P --> I["app.use(i18n)"]
  I --> R["app.use(router)"]
  R --> A["app.use(analyticsPlugin)"]
  A --> M["app.mount"]
  A -->|"app.provide"| C["компоненты"]
  A -->|"router.afterEach"| N["навигация"]
```

## Типизация

`app.use` принимает `...options: any[]`, поэтому тип опций проверяется только внутри `install`. Чтобы ошибка была видна на месте вызова, используйте обёртку:

```ts
import type { App } from 'vue'
import { analyticsPlugin, type AnalyticsPluginOptions } from './plugin'

export function installAnalytics(app: App, options: AnalyticsPluginOptions) {
  app.use(analyticsPlugin, options)
}
```

Для `inject` в компонентах достаточно `InjectionKey<Analytics>` — см. [[Dependency Injection (Provide, Inject Pattern)]]. Если плагин пишет в `globalProperties`, добавьте аугментацию:

```ts
declare module 'vue' {
  interface ComponentCustomProperties {
    $analytics: Analytics
  }
}
```

## Ленивые плагины

Тяжёлый плагин (аналитика, карты, редактор) не обязан попадать в основной бандл. Его можно загрузить перед монтированием:

```ts
// app/bootstrap.ts
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './providers/router'

export async function bootstrap() {
  const app = createApp(App)
  app.use(router)

  if (import.meta.env.VITE_ANALYTICS === 'on') {
    const { analyticsPlugin } = await import('@/shared/analytics/plugin')
    app.use(analyticsPlugin, { endpoint: '/analytics', router })
  }

  await router.isReady()
  app.mount('#app')
}
```

Динамический `import()` выделяет плагин в отдельный чанк. Компромисс: монтирование ждёт загрузки чанка, поэтому для критичных плагинов лучше обычный статический импорт.

## Антипаттерны

- **Плагин-бог.** Один `app.use(appPlugin)` регистрирует 40 компонентов и 12 сервисов. Разделяйте по назначению: UI-кит, аналитика, i18n — разные плагины.
- **Скрытая зависимость.** Плагин читает `localStorage` и `window` без проверки — SSR падает. Проверяйте среду или передавайте адаптер опцией.
- **Глобальные компоненты вместо импортов.** Ухудшает tree-shaking и скрывает, откуда взялся тег. Глобальные компоненты оправданы в UI-ките и Nuxt-модулях.
- **Мутация чужих настроек.** Плагин перезаписывает `app.config.errorHandler` или `warnHandler` без сохранения предыдущего значения. Сохраняйте ссылку и вызывайте её.

## Связанное

- [[Vue Application & createApp]]
- [[Provide & Inject]]
- [[Dependency Injection (Provide, Inject Pattern)]]
- [[Vue Router 5]]
- [[Store Plugins]]
