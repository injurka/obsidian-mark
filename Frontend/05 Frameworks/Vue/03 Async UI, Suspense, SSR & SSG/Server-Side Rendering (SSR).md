---
type: note
tags:
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Server-Side Rendering (SSR)

SSR — рендер Vue-приложения в HTML на сервере на каждый запрос, с последующей гидрацией того же приложения в браузере. Пользователь и поисковик получают готовую разметку сразу, интерактивность появляется после загрузки JS.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). SSR-часть ядра (`vue/server-renderer`) стабильна; экспериментальны только `Suspense` и стриминг-сценарии поверх него.

Схема: путь одного SSR-запроса — от `router.push(url)` на сервере до гидрации готового HTML в браузере.

```mermaid
sequenceDiagram
  participant B as Браузер
  participant N as Node-сервер
  participant A as Приложение
  participant R as Рендерер
  B->>N: GET /products/42
  N->>A: createSSRApp и новый Pinia
  A->>A: router.push(url) и router.isReady()
  A->>R: renderToString(app, ctx)
  R-->>A: HTML и ctx.teleports
  A-->>N: html и сериализованный state
  N-->>B: HTML со стейтом и entry-скриптом
  B->>B: загрузка клиентского бандла
  B->>A: createSSRApp().mount на корень
  Note over B,A: гидрация сверяет DOM и навешивает обработчики
```

## Базовый API

```ts
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

const app = createSSRApp({ template: '<div>{{ msg }}</div>', data: () => ({ msg: 'hi' }) })

const html = await renderToString(app)
```

- `createSSRApp` — тот же `createApp`, но клиент при `mount()` **гидрирует** существующий DOM, а не строит новый.
- `renderToString(app, ctx?)` → `Promise<string>`; `ctx` — SSR-контекст, в него складываются телепорты, head-данные, состояние.

## Два входа и изоморфный код

Одно и то же приложение собирается дважды: для сервера (шаблоны компилируются в конкатенацию строк) и для клиента (в render-функции VDOM). Общий код называют **universal / isomorphic**.

```ts
// src/app.ts — общий код, вызывается на каждый запрос
import { createSSRApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { createRouter } from './router'

export function createApp() {
  const app = createSSRApp(App)
  const pinia = createPinia()
  const router = createRouter()
  app.use(pinia).use(router)
  return { app, pinia, router }
}
```

```ts
// src/entry-server.ts
import { renderToString } from 'vue/server-renderer'
import { createApp } from './app'

export async function render(url: string) {
  const { app, router, pinia } = createApp()
  await router.push(url)
  await router.isReady() // ждём разрешения асинхронных гардов и ленивых компонентов

  const ctx: { teleports?: Record<string, string> } = {}
  const html = await renderToString(app, ctx)

  return { html, state: pinia.state.value, teleports: ctx.teleports }
}
```

```ts
// src/entry-client.ts
import { createApp } from './app'

const { app, router } = createApp()

// Гидрация: DOM уже есть в HTML, Vue привязывается к нему
router.isReady().then(() => app.mount('#app'))
```

> [!tip] Роутер на сервере и клиенте разный по истории: `createMemoryHistory()` на сервере, `createWebHistory()` в браузере. Удобно прятать это в `createRouter()` через `import.meta.env.SSR`.

## Гидрация

Гидрация — сопоставление компонентов с готовыми DOM-узлами и навешивание обработчиков. Требования:

1. **Тот же вход в состояние.** Серверный стейт (данные, Pinia) должен быть сериализован в HTML и восстановлен до `mount()`.
2. **Тот же результат рендера.** Иначе hydration mismatch: Vue выбросит несовпавшие узлы и перерисует их, потеряв производительность.

Разбор причин и лечения — [[Hydration Mismatches (Debugging)]]; стратегии отложенной гидрации — [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]].

## Данные, контекст и сторы

- `onServerPrefetch()` — единственный «хук данных» в setup, который отрабатывает на сервере до рендера.
- `useSSRContext()` — доступ к `ctx` для head-тегов и прочих данных рендера.
- **Кросс-запросное загрязнение**: модульные синглтоны на сервере живут между запросами. Стор и роутер создаём внутри `createApp()`, на каждый запрос — новый экземпляр.

Pinia для SSR готова из коробки: `useStore()` вызывается в `setup()`, состояние лежит в `pinia.state.value`.

```ts
// server: после renderToString
import { stringify } from 'devalue'
const serialized = stringify(pinia.state.value) // уже безопасно для <script>
```

```ts
// client: до app.mount()
import { parse } from 'devalue'
const text = document.getElementById('pinia-state')?.textContent
if (text) pinia.state.value = parse(text)
```

`devalue` поддерживает `Map`/`Set`/`Date` и экранирует опасные символы; `JSON.stringify` быстрее, но требует ручной защиты от `</script>` и XSS. Детали — [[SSR with Pinia]] и [[Security: XSS, CSRF & CSP]].

## Кэширование

SSR дорог: каждый запрос — это рендер. Слои кэша:

| Слой | Что кэшируем | Инвалидация |
|---|---|---|
| CDN / reverse proxy | готовый HTML по URL (+ `Vary` по языку/устройству) | TTL, purge по деплою |
| Серверный page cache | HTML + сериализованный стейт | TTL, stale-while-revalidate |
| Data cache | ответы API / результаты запросов | ключ + TTL, теги |

Правила простые: персональные страницы (корзина, профиль) — `private, no-store`; публичные — `s-maxage` + `stale-while-revalidate`. Кэшировать HTML с устаревшим стейтом опаснее, чем перерендерить.

## Node и edge

- Node: `renderToString` или стриминг (`renderToNodeStream`/`pipeToNodeWritable`).
- Edge/Workers: только Web Streams — `renderToWebStream`, и **не** `renderToNodeStream`: ESM-сборка `vue/server-renderer` отвязана от `node:stream`.
- Ограничения edge: размер бандла, отсутствие `node:*`, нет долгого кэша в памяти — кэш выносится в KV/CDN.
- Многие зависимости (markdown-парсеры, ORM) не работают на edge — их выносят в отдельный Node-сервис.

## Гибридные режимы

В Nuxt (4.7.1) режим задаётся глобально и per-route через `routeRules`:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  routeRules: {
    '/': { prerender: true },        // SSG на билде
    '/products/**': { swr: 3600 },   // stale-while-revalidate
    '/blog/**': { isr: 3600 },       // инкрементальная регенерация в CDN
    '/checkout': { ssr: false },     // чистый CSR для интерактива
  },
})
```

| Режим | HTML рендерится | Когда | TTFB | Свежесть данных |
|---|---|---|---|---|
| CSR | в браузере | приложение за логином | минимальный | всегда свежие |
| SSR | на сервере по запросу | персонализация + SEO | средний/высокий | свежие |
| SSG | на билде | контент, который меняется редко | минимальный | на момент деплоя |
| ISR | на сервере/CDN по таймеру | каталог, блог с обновлениями | минимальный | отстаёт на TTL |
| Streaming | на сервере, чанками | долгие данные, тяжёлый layout | минимальный (шелл) | свежие |

## Пример сервера на Express

```ts
// server.ts
import express from 'express'
import { readFileSync } from 'node:fs'
import { render } from './dist/server/entry-server.js'

const isProd = process.env.NODE_ENV === 'production'
const template = readFileSync('dist/client/index.html', 'utf-8')

const server = express()

server.use(
  '/assets',
  express.static('dist/client/assets', { immutable: true, maxAge: '1y' }),
)

server.use(async (req, res) => {
  try {
    const { html: appHtml, state } = await render(req.originalUrl)

    // сериализованный стейт вставляем до клиентского бандла
    const payload = JSON.stringify(state).replace(/</g, '\\u003c')
    const page = template
      .replace('<!--app-html-->', appHtml)
      .replace('<!--app-state-->', `<script>window.__STATE__=${payload}</script>`)

    // публичный HTML можно кэшировать на CDN
    res.setHeader('Cache-Control', isProd ? 'public, s-maxage=60, stale-while-revalidate=300' : 'no-store')
    res.status(200).set({ 'Content-Type': 'text/html' }).end(page)
  } catch (err) {
    console.error(err)
    res.status(500).end('Internal Server Error')
  }
})

server.listen(3000, () => console.log('http://localhost:3000'))
```

Тот же `render(url)` переиспользуется в h3/Nitro-обёртке: `renderToString` не зависит от HTTP-фреймворка, поэтому в Nitro-хендлере меняется только транспорт.

## Ограничения SSR

- Нет `window`/`document` в общем коде: браузерные API — только в `onMounted` или через `typeof window !== 'undefined'`.
- `onMounted`/`onUpdated` на сервере не вызываются; сайд-эффекты в `setup()` нечем убирать.
- Стор и роутер — на каждый запрос, иначе утечка данных между пользователями.
- Реальная сложность — не `renderToString`, а два билда, манифест ассетов, роутинг, данные и кэш. Поэтому в продакшене берут Nuxt, а не собственный сервер.

## Практика

**Упражнение.** Поднять минимальный SSR на Vite + Express с сериализацией состояния и проверить отсутствие утечки между запросами — 40 минут.

1. Соберите `entry-server.ts` и `entry-client.ts` на общем `createApp()`. Сервер: `router.push(url)` → `router.isReady()` → `renderToString(app, ctx)` → вставка HTML в шаблон.
2. Подключите Pinia: на сервере `devalue.stringify(pinia.state.value)` в `window.__STATE__` до клиентского бандла, на клиенте — `parse` и присвоение **до** `app.mount()`.
3. Проверьте `curl -s localhost:3000/products/42`: данные товара должны быть в HTML, а не только в JSON, `<div id="app">` — не пустой.
4. Сделайте два параллельных запроса с разными пользователями (cookie или header) и убедитесь, что состояние не пересекается: стор и роутер создаются внутри `createApp()`, а не на уровне модуля.

**Критерий готовности:**
- `curl` отдаёт HTML с отрендеренными данными и сериализованным стейтом; консоль клиента без hydration mismatch.
- Два одновременных запроса получают разные `state` — проверено двумя `curl` с разными cookie.

**Вопросы для самопроверки.**
1. Чем `createSSRApp` отличается от `createApp`?
   <details><summary>Ответ</summary>Тем же API, но при `mount()` он гидрирует существующий DOM вместо создания нового: навешивает обработчики на серверную разметку и сверяет узлы.</details>
2. Почему Pinia и роутер создаются на каждый запрос?
   <details><summary>Ответ</summary>Node-процесс один на все запросы, поэтому модульный синглтон хранит состояние между пользователями — кросс-запросное загрязнение. Новый экземпляр внутри `createApp()` изолирует запросы.</details>
3. Почему `onServerPrefetch` работает, а `onMounted` — нет, и как получить данные до рендера?
   <details><summary>Ответ</summary>`onMounted` и `onUpdated` на сервере не вызываются: DOM не монтируется. Данные грузятся в `onServerPrefetch` или до `renderToString` в router-гардах и попадают в сериализованный стейт.</details>

## Связанное

- [[Async UI & Hydration]]
- [[Streaming SSR (Vue)]]
- [[Hydration Mismatches (Debugging)]]
- [[SSR with Pinia]]
- [[Server-Side Lifecycle (SSR)]]
