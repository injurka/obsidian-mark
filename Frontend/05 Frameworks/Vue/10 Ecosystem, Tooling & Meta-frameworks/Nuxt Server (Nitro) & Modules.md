---
type: note
tags:
  - vue/ecosystem
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Nuxt Server (Nitro) & Modules

Серверная часть Nuxt — это Nitro: отдельный HTTP-рантайм на h3, который собирает `server/` в standalone-приложение и умеет деплоиться на полтора десятка платформ без правки кода. Модули — второй слой расширения: они дописывают в приложение компоненты, плагины, серверные роуты и конфиг, оставаясь обычными npm-пакетами.

> [!info] Актуально на декабрь 2026: Nuxt 4.7.1 собирает сервер на Nitro v2 (`nitropack`); с 4.7 можно переключиться на **Nitro v3** (3.0 RC), который станет дефолтом в Nuxt 5. HTTP-слой — h3 2.1.1 (в Nitro v2 — h3 v1, 1.15.x).

## Nitro: что он берёт на себя

- **Сборка сервера** — `nuxt build` кладёт в `.output/` standalone-сервер, которому не нужен `node_modules`.
- **Пресеты деплоя** — Node, Bun, Deno, Cloudflare Workers, Netlify, Vercel и остальные; пресет выбирается переменной `NITRO_PRESET` или конфигом.
- **Гибридный рендеринг** — `routeRules` решают для каждого маршрута, что делать: пререндер, кэш, редирект, SPA.
- **Хранилище** — `useStorage()` поверх unstorage с драйверами (fs, redis, memory, cloudflare-kv).
- **HMR и прямые вызовы** — в dev серверные файлы живут с горячей заменой; `$fetch('/api/...')` на сервере зовёт обработчик напрямую, без сети.

## h3 и событие запроса

Обработчик — функция `(event) => результат`. `event` — нормализованный запрос h3: параметры, заголовки, тело, `event.context` для того, что дописали middleware. Возвращать можно объект или массив (JSON сам), строку, `Response`, `Blob`, поток, промис.

```ts
// server/api/user/[id].ts
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const { expand } = getQuery(event)      // ?expand=true
  setHeader(event, 'cache-control', 'no-store')
  return { id, expand: expand === 'true', body: await readBody(event) }
})
```

## Файлы и маршруты

| Файл | URL |
|---|---|
| `server/api/hello.ts` | `/api/hello` |
| `server/routes/health.ts` | `/health` (без префикса) |
| `server/api/users/[id].ts` | `/api/users/:id` |
| `server/api/users/index.get.ts` | `/api/users` (только GET) |
| `server/api/files/[...path].ts` | `/api/files/**` (catch-all) |

Суффикс `.get`/`.post`/`.delete` ограничивает метод — на остальные Nitro отдаст `405`. Сегменты: `[id]` — параметр, а необязательный — те же скобки, удвоенные.

## Middleware, плагины, утилиты

```ts
// server/middleware/auth.ts — выполняется до любого роута
export default defineEventHandler((event) => {
  const token = getHeader(event, 'authorization')?.replace('Bearer ', '')
  event.context.user = token ? { id: 1, role: 'admin' } : null
})
```

```ts
// server/plugins/db.ts — старт рантайма, а не запроса
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    event.context.startedAt = Date.now()
  })
})
```

- Middleware ничего не возвращает и не закрывает ответ: только читает, дописывает контекст или бросает ошибку.
- `server/utils/` авто-импортируется в серверном контексте; `server/types/` — только типы (вложенные папки не сканируются).
- Алиас `#server`: `import { formatUser } from '#server/utils/formatUser'` вместо `../../../utils/...`. Работает только внутри `server/`.

## Storage

```ts
// server/api/counter.post.ts
export default defineEventHandler(async () => {
  const storage = useStorage('redis')
  const next = ((await storage.getItem<number>('counter')) ?? 0) + 1
  await storage.setItem('counter', next)
  return { current: next }
})
```

Драйвер подключается в `nitro.storage` или программно из плагина (`storage.mount('redis', redisDriver({...}))`), параметры — из `runtimeConfig`. Ключи `cache:`, `data:` уже смонтированы.

## Route rules: кэш и режим рендера

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  routeRules: {
    '/': { prerender: true },                       // HTML на этапе сборки
    '/blog/**': { swr: 600 },                       // отдать старое, обновить в фоне
    '/api/catalog/**': { cache: { maxAge: 3600 } }, // кэш ответа на час
    '/old': { redirect: { to: '/new', status: 302 } },
    '/admin/**': { ssr: false },                    // SPA-режим
    '/api/**': { headers: { 'x-api': 'v1' } },
  },
})
```

Правила с `*`/`**` матчатся по пути, порядок и приоритет — от специфичного к общему. На Nitro v3 заголовки из `headers` применяются **после** обработчика и перекрывают одноимённые, выставленные им.

## `nuxt/server`: код, переживающий переезд на Nuxt 5

Проблема перехода: в Nuxt 4 авто-импорты в `server/` — это h3 v1, а в Nuxt 5 — h3 v2 с другим объектом события. Хелперы `nuxt/server` дают один и тот же код для обеих версий.

```ts
// server/api/items.get.ts
import { defineHandler, getQuery, setResponseStatus } from 'nuxt/server'

export default defineHandler((event) => {
  const { limit } = getQuery(event)
  setResponseStatus(event, 200)
  return { limit: Number(limit ?? 20) }
})
```

| В h3 v1 | В `nuxt/server` |
|---|---|
| `defineEventHandler` | `defineHandler` (с 4.7); `defineEventHandler` — алиас с 4.6 |
| `event.node.req` / `event.node.res` | `event.req` / `event.res` |
| `handleCors({ origin: 'https://x' })` | `origin` — `'*'`, `'null'`, массив или функция |
| глобальный `$fetch` в сервере | `serverFetch(event, path)` → `Response` |

> [!warning] Не смешивай объекты событий. Если импортировал `defineHandler` из `nuxt/server`, то и хелперы бери оттуда; h3 v1-хелперы ждут другое событие. Для того, чего в `nuxt/server` нет (`readMultipartFormData`, `proxyRequest`, `useStorage`, `defineCachedEventHandler`), импорт из `h3`/`nitropack/runtime` остаётся — такой файл привязан к версии рантайма.

## Модули: `defineNuxtModule`

```ts
// modules/uptime.ts
import { addServerHandler, createResolver, defineNuxtModule } from '@nuxt/kit'

export default defineNuxtModule({
  meta: {
    name: 'nuxt-uptime',
    configKey: 'uptime',          // ключ в nuxt.config
    compatibility: { nuxt: '>=4.0.0' },
  },
  defaults: { route: '/api/uptime', enabled: true },
  setup(options, nuxt) {
    if (!options.enabled) return
    const { resolve } = createResolver(import.meta.url)
    addServerHandler({
      route: options.route,
      handler: resolve('./runtime/uptime'),
    })
  },
})
```

```ts
// modules/uptime/runtime/uptime.ts
export default defineEventHandler(() => ({ ok: true, pid: process.pid }))
```

В `nuxt.config` модуль ставится путём или пакетом: `modules: ['./modules/uptime']`, опции — под ключом `uptime`.

`defineNuxtModule` мержит `defaults` с `meta.configKey`, не даёт поставить модуль дважды, проверяет `compatibility.nuxt`, регистрирует `hooks` и типизирует опции. Внутри `setup` доступен `@nuxt/kit`: `addComponent(sDir)`, `addPlugin`, `addImports`, `addServerHandler`, `extendPages`, `installModule`.

- Код, который должен попасть в **рантайм** пользователя (компоненты, плагины, серверные роуты), лежит в `runtime/` и подключается путём `resolve('./runtime/...')`.
- Опубликованный модуль не может рассчитывать на авто-импорты внутри `runtime/` — только явные импорты.
- `moduleDependencies` с версиями, `defaults` и `overrides` задают порядок и совместимость с другими модулями.

## Слои (layers)

Слой — почти полное Nuxt-приложение (components, composables, pages, server, config), подключаемое через `extends`. Приоритет: файлы проекта > авто-сканированные `~~/layers` (по алфавиту, Z выше A) > `extends` (первый выше второго). Алиас `#layers/<name>` ведёт на `srcDir` слоя: так переиспользуют тему без публикации модуля.

## Как проходит запрос

Схема: путь HTTP-запроса через Nitro — от middleware до кэша и хранилища.

```mermaid
flowchart TD
  C["GET /api/catalog?page=2"] --> N["Nitro: middleware, event.context"]
  N --> M["auth и правило кэша для пути"]
  M --> K{"Кэш свежий?"}
  K -->|"да"| HIT["JSON из кэша"]
  K -->|"нет"| R["route handler"]
  R --> S["storage: getItem"]
  S --> W["ответ и запись в кэш"]
```

Схема: как `setup` модуля через kit вклинивается в оба контекста приложения.

```mermaid
flowchart TD
  MOD["defineNuxtModule setup"] --> KIT["@nuxt/kit"]
  KIT --> C1["addComponent<br/>addImports"]
  KIT --> C3["addServerHandler<br/>extendPages"]
  C1 --> APP["app/ в рантайме"]
  C3 --> SRV["server/ в рантайме"]
```

Модуль не правит чужие файлы, а регистрирует вкладки через kit — поэтому его можно поставить и снять одной строкой в `nuxt.config`.

## Связанное

- [[Nuxt 4 & 5]]
- [[Data Fetching Fundamentals]]
- [[Server-Side Rendering (SSR)]]
- [[Fetch API, Axios & Ofetch]]
- [[Monorepo (pnpm workspace, Turborepo)]]
