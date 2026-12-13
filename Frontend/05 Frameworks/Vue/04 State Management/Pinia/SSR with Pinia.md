---
type: note
tags:
  - vue/state
  - vue/state/pinia
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# SSR с Pinia

На сервере каждый HTTP-запрос должен получать **свой** инстанс Pinia: сторы живут в нём, а не в модуле. Иначе состояние одного пользователя утечёт в ответ другому. Схема всегда одна: создать `pinia` внутри обработчика запроса → наполнить сторы → сериализовать `pinia.state.value` в HTML → на клиенте восстановить состояние до первого `useStore()`.

> [!info] Актуально на декабрь 2026: Pinia 4.1.0, Vue 3.5.47 (stable), `@pinia/nuxt` для Nuxt 4.7.1.

Схема: полный цикл — инстанс на запрос, сериализация состояния в HTML, восстановление строго до первого `useStore()`.

```mermaid
sequenceDiagram
  participant B as Браузер
  participant Srv as Сервер
  participant P as Pinia на запрос
  participant St as Стор
  B->>Srv: GET url
  Srv->>P: createPinia внутри обработчика
  Srv->>St: useAuthStore(pinia), restoreSession()
  St-->>P: состояние в pinia.state.value
  Srv->>Srv: renderToString(app)
  Srv->>Srv: stringify(pinia.state.value) через devalue
  Srv-->>B: HTML и script id pinia-state
  B->>B: parse состояния
  B->>P: createPinia и state.value = parse
  B->>P: app.use(pinia)
  B->>St: useStore() получает готовое состояние
  Note over B,St: восстановление строго до первого useStore
```

## Зачем отдельный инстанс на запрос

Node-процесс обслуживает много запросов одновременно, а ES-модули вычисляются один раз. Всё, что создано на уровне модуля, — общее для всех запросов.

```ts
// ❌ один стор на процесс: корзина пользователя A попадает в HTML пользователю B
export const pinia = createPinia()
```

```ts
// ✅ инстанс создаётся в обработчике запроса
export async function render(url: string) {
  const pinia = createPinia()
  const app = createSSRApp(App).use(pinia)
  return renderToString(app)
}
```

Правило простое: `createPinia()` — внутри функции, вызываемой на запрос. Не в модуле, не в глобальном синглтоне, не в `app.ts`, который импортируется один раз.

## Серверный entry

```ts
// entry-server.ts
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createRouter } from 'vue-router'
import { stringify } from 'devalue'
import App from './App.vue'
import { createAppRouter } from './router'

export async function render(url: string) {
  const app = createSSRApp(App)

  // 1. свежие инстансы на каждый запрос
  const pinia = createPinia()
  const router = createAppRouter()

  app.use(pinia)
  app.use(router)

  // 2. навигация и загрузка данных до рендера
  await router.push(url)
  await router.isReady()

  const auth = useAuthStore(pinia) // инстанс передан явно — вне setup()
  await auth.restoreSession()

  // 3. рендер в строку
  const html = await renderToString(app)

  // 4. состояние сторов → в HTML (devalue экранирует небезопасные символы)
  const state = stringify(pinia.state.value)

  return { html, state }
}
```

```ts
// server.ts (express-подобный обработчик)
app.get('*', async (req, res) => {
  const { html, state } = await render(req.originalUrl)

  res.end(`
    <!DOCTYPE html>
    <html>
      <body>
        <div id="app">${html}</div>
        <script type="application/json" id="pinia-state">${state}</script>
        <script type="module" src="/entry-client.ts"></script>
      </body>
    </html>
  `)
})
```

`devalue` умеет `Date`, `Map`, `Set`, `undefined` и циклические ссылки — в отличие от `JSON.stringify`. Он уже экранирует символы, опасные внутри `<script>`, поэтому дополнительное HTML-экранирование сломает парсинг.

## Гидрация на клиенте

```ts
// entry-client.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { parse } from 'devalue'
import App from './App.vue'
import { createAppRouter } from './router'

const app = createApp(App)

const pinia = createPinia()
const el = document.getElementById('pinia-state')
if (el?.textContent) {
  // ⚠️ до app.use(pinia) и до первого useStore()
  pinia.state.value = parse(el.textContent)
}

app.use(pinia)
app.use(createAppRouter())
app.mount('#app')
```

Порядок критичен: если стор вызовут раньше восстановления, он создастся с дефолтным состоянием, а гидрация применится поверх — получите рассинхрон с серверным HTML и ошибку hydration mismatch ([[Hydration Mismatches (Debugging)]]).

## Использование стора вне `setup()`

Внутри `setup()` Pinia сама находит инстанс приложения. Вне его — гарды роутера, `serverPrefetch`, Nuxt-плагины — инстанс передаётся аргументом.

```ts
router.beforeEach((to) => {
  const auth = useAuthStore(pinia) // ✅ правильный инстанс для текущего приложения
  if (to.meta.requiresAuth && !auth.isLoggedIn) return '/login'
})
```

```ts
// Options API: Pinia доступна как this.$pinia
export default {
  async serverPrefetch() {
    const store = useMainStore(this.$pinia)
    await store.fetchData()
  },
}
```

```vue
<script setup lang="ts">
// в setup() ничего передавать не нужно, в т.ч. в onServerPrefetch
const store = useMainStore()
onServerPrefetch(async () => {
  await store.fetchData()
})
</script>
```

## Nuxt

В Nuxt руками ничего создавать не нужно: модуль `@pinia/nuxt` создаёт инстанс на запрос, делает автоимпорты и передаёт состояние через payload.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@pinia/nuxt'],
})
```

```ts
// stores/counter.ts — обычный defineStore, без изменений
export const useCounterStore = defineStore('counter', () => {
  const count = ref(0)
  return { count }
})
```

Особенности Nuxt:

- `useStore()` работает в `setup`, в middleware, в `useAsyncData` и в серверных хендлерах.
- Состояние передаётся через `nuxtApp.payload.pinia` — отдельный `<script id="pinia-state">` не нужен.
- Плагины Pinia подключаются Nuxt-плагином: `nuxtApp.$pinia.use(...)`.
- Для данных запроса используйте `useAsyncData`/`useFetch`, а не ручное наполнение сторов в `onServerPrefetch`.

## Что где создаётся

| Объект | Сервер | Клиент |
|---|---|---|
| `createPinia()` | на каждый запрос | один раз при загрузке |
| Сторы | на каждый запрос (внутри инстанса) | из гидрации + при первом обращении |
| `pinia.state.value` | источник для сериализации | приёмник при гидрации |
| Роутер | на каждый запрос | один раз |
| Плагины | выполняются и на сервере | выполняются на клиенте |

## Подводные камни

- **Модульный `createPinia`** — самая частая причина утечки состояния между пользователями.
- **Несериализуемое состояние** — классы, функции, `File`, `Blob` в сторе не переживут `devalue`/`JSON`. Держите в сторе только данные.
- **Побочные эффекты в действиях на сервере** — `localStorage`, `window`, аналитика, `document` должны быть под проверкой `typeof window !== 'undefined'` или в `onMounted`.
- **Тяжёлые запросы в `setup()`** — они выполнятся на каждый SSR-рендер; данные грузите через `onServerPrefetch`/`useAsyncData`, чтобы кэшировать и отменять.
- **Гидрация после монтирования** — мигание темы и рассинхрон; восстанавливайте состояние до `app.use(pinia)`.
- **Сторы-синглтоны из композаблов** — модульный `ref` на сервере общий для всех запросов ([[Shared State with Composables]]).

## Связанное

- [[Pinia]]
- [[Server-Side Rendering (SSR)]]
- [[Hydration Mismatches (Debugging)]]
- [[pinia-plugin-persistedstate]]
- [[Nuxt 4 & 5]]
