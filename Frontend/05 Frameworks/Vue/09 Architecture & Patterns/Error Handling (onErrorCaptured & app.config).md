---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Error Handling (onErrorCaptured & app.config)

В Vue нет компонента `ErrorBoundary`, как в React. Его роль играют два механизма: `onErrorCaptured` (`errorCaptured` в Options API) — локальная граница в дереве компонентов, и `app.config.errorHandler` — последний обработчик на уровне приложения, куда обычно подключают Sentry.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). В Vapor-режиме `app.config.globalProperties` не работает; доступность конкретных хуков проверяйте на своей сборке 3.6 RC.

## Кто что ловит

| Механизм | Область | Когда вызывается | Типичное применение |
|---|---|---|---|
| `onErrorCaptured` | поддерево компонента | ошибка потомка, всплывает вверх | локальный fallback, повторная загрузка блока |
| `errorCaptured` | то же, Options API | то же | поддержка старых компонентов |
| `app.config.errorHandler` | всё приложение | ошибка дошла до корня | логирование, Sentry, единая политика |
| `window.onerror` | страница | ошибка вне Vue | сбой загрузки чанка, сторонний скрипт |
| `unhandledrejection` | страница | отклонённый промис без `catch` | запросы, таймеры, отвязанный async |

Vue перехватывает ошибки только там, где сам вызывает ваш код: рендер, `setup`, lifecycle-хуки, обработчики событий, вотчеры, директивы, transition-хуки. Ошибка, ушедшая в `setTimeout` или в промис без `await`, до Vue не доходит.

## Локальная граница: onErrorCaptured

```vue
<!-- app/providers/ErrorBoundary.vue -->
<script setup lang="ts">
import { onErrorCaptured, ref } from 'vue'

const props = defineProps<{
  onReport?: (error: unknown, info: string) => void
}>()

const emit = defineEmits<{ retry: [] }>()

const error = ref<unknown>(null)
const info = ref('')

onErrorCaptured((err, _instance, errorInfo) => {
  error.value = err
  info.value = errorInfo
  props.onReport?.(err, errorInfo)
  // не глушим ошибку: она уйдёт в app.config.errorHandler и Sentry
})

function retry() {
  error.value = null
  info.value = ''
  emit('retry') // родитель меняет key и монтирует блок заново
}
</script>

<template>
  <slot v-if="!error" />
  <div v-else role="alert" class="error-box">
    <p>Блок не загрузился.</p>
    <p v-if="info" class="error-box__code">Код: {{ info }}</p>
    <button type="button" @click="retry">Повторить</button>
  </div>
</template>
```

Использование — родитель владеет ключом перемонтирования:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import ErrorBoundary from '@/app/providers/ErrorBoundary.vue'
import UserProfile from '@/widgets/user-profile'

const attempt = ref(0)
</script>

<template>
  <ErrorBoundary @retry="attempt++">
    <UserProfile :key="attempt" :user-id="42" />
  </ErrorBoundary>
</template>
```

Важно: `return false` останавливает не только всплытие, но и вызов `app.config.errorHandler`. Если граница глушит ошибку, отправляйте её в мониторинг сама — через `onReport` или `Sentry.captureException`. Не возвращайте `false` «на всякий случай».

## Глобальный обработчик

```ts
// app/main.ts
import { createApp } from 'vue'
import App from './App.vue'
import { reportError } from '@/shared/lib/monitoring'

const app = createApp(App)

app.config.errorHandler = (err, instance, info) => {
  reportError(err, {
    component: instance?.$options.name ?? 'anonymous',
    info,
  })
}

app.config.warnHandler = (message, _instance, trace) => {
  if (import.meta.env.DEV) console.warn(message, trace)
}

app.mount('#app')
```

- `info` — место сбоя (`render function`, `setup function`, `native event handler`). В production Vue отдаёт короткий код вместо полной строки; расшифровка есть в официальном Error Reference.
- По умолчанию необработанная ошибка в dev пробрасывается, а в production только пишется в консоль. `app.config.throwUnhandledErrorInProduction = true` заставляет бросать её и в production — чтобы мониторинг увидел сбой, но пользователь рискует получить белый экран. Включайте осознанно.
- Не показывайте в UI текст `err.message` и stack: там бывают внутренние URL, SQL и имена полей.

## Асинхронные ошибки

`async setup()` и `<Suspense>` (в 3.5 всё ещё экспериментален) — отдельный случай. Если `setup()` бросил ошибку после `await`, Vue всё равно попытается отрендерить шаблон, и тот может упасть второй раз на отсутствующих данных. Граница получит две ошибки: сначала из `setup`, затем из рендера — обрабатывайте обе.

```ts
// Ошибки, которые Vue не видит: отвязанные промисы и таймеры
window.addEventListener('unhandledrejection', (event) => {
  reportError(event.reason, { source: 'unhandledrejection' })
})

window.addEventListener('error', (event) => {
  reportError(event.error ?? event.message, { source: 'window.error' })
})
```

Внутри компонента предпочитайте `try/catch` вокруг конкретной операции: он даёт контекст (какая кнопка, какой запрос) и позволяет показать ошибку рядом с формой, а не на весь экран.

## Sentry

```ts
// app/providers/monitoring.ts
import * as Sentry from '@sentry/vue'
import type { App } from 'vue'

export function setupMonitoring(app: App) {
  Sentry.init({
    app,
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    beforeSend(event) {
      // при необходимости вырезать PII: email, телефон, токены в query
      return event
    },
  })
}
```

Если Sentry подключён, отдельный `app.config.errorHandler` из предыдущего раздела не нужен: выберите один механизм.

Sentry Vue SDK сам подписывается на `app.config.errorHandler`. Если назначить свой обработчик **после** `Sentry.init`, встроенная отправка перестанет работать: либо передайте `app` в `init` и не перезаписывайте handler, либо вызывайте `Sentry.captureException(err, { extra: { info } })` из своего.

## Что показывать пользователю

| Ситуация | Реакция UI |
|---|---|
| Упал виджет на странице | inline-заглушка и кнопка «Повторить», остальная страница живёт |
| Не загрузился чанк маршрута | fallback страницы и `location.reload()` по кнопке |
| Ошибка отправки формы | сообщение у формы, введённые данные сохранить |
| Нет данных для рендера страницы | полноэкранное состояние с support-id |
| Ошибка в фоновом опросе | тихо логировать, не мигать пользователю |

Схема: путь ошибки, когда граница не глушит её; `return false` в `onErrorCaptured` останавливает шаг к `app.config.errorHandler` и Sentry.

```mermaid
sequenceDiagram
  participant C as Ребёнок
  participant B as Boundary
  participant G as errorHandler
  participant S as Sentry
  C->>C: throw в render, setup
  C->>B: onErrorCaptured
  B->>G: всплывает выше
  G->>S: captureException с info
  B->>B: fallback и кнопка retry
  B->>C: новый key, монтаж
```

## Практические правила

- Граница — на уровне виджета или страницы, не на каждом компоненте: иначе fallback появляется вместо каждой кнопки.
- Fallback не рендерит сломанное поддерево, иначе получится цикл «ошибка → ререндер → ошибка».
- Ошибки маршрутов ловите через `onError` в `router.onError` и `router.push().catch()` — навигационные сбои не всегда проходят через компонентное дерево.
- В тестах проверяйте fallback: `mount` с компонентом, который бросает в `setup`, и ассерт по `role="alert"`.

## Связанное

- [[Suspense (Experimental)]]
- [[Async UI & Hydration]]
- [[Vue Application & createApp]]
- [[Component Testing]]
- [[Security: XSS, CSRF & CSP]]
