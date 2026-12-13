---
type: note
tags:
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Streaming SSR (Vue)

Стриминг отдаёт HTML частями: сначала шелл (`<head>`, стили, entry-скрипты), затем тело по мере готовности компонентов. Браузер начинает парсить и красить страницу, пока сервер ещё рендерит остальное.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). Стриминговые API `vue/server-renderer` стабильны, но их польза целиком зависит от `<Suspense>`, который в 3.5 **экспериментален**. В Nuxt стриминг — экспериментальная опция с 4.5.

Схема: порядок чанков при стриминге — шелл уходит сразу, `Suspense` отдаёт fallback, поздний контент доезжает вместе с inline-скриптом.

```mermaid
sequenceDiagram
  participant B as Браузер
  participant S as Сервер
  participant R as Рендерер
  B->>S: GET /article
  S->>R: renderToWebStream(app)
  R-->>S: шелл, head и стили
  S-->>B: чанк 1
  R->>R: встречает Suspense, отдаёт fallback
  R-->>S: fallback и остальное дерево
  S-->>B: чанк 2
  Note over B,S: парсинг и первая отрисовка уже идут
  R-->>S: готовая разметка и inline-скрипт
  S-->>B: чанк 3
  B->>B: замена fallback на контент
  R-->>S: state в конце документа
  S-->>B: чанк 4
  B->>B: гидрация после закрывающего тега
```

## API

| Функция | Вход/выход | Где работает |
|---|---|---|
| `renderToString(app, ctx?)` | `Promise<string>` | везде, буферизует всё |
| `renderToNodeStream(app, ctx?)` | Node `Readable` | только CJS-сборка; нет в ESM-сборке пакета |
| `pipeToNodeWritable(app, ctx, writable)` | `void` | Node, любой `Writable` |
| `renderToWebStream(app, ctx?)` | `ReadableStream` | Workers, edge, `Response` |
| `pipeToWebWritable(app, ctx, writable)` | `void` | где нет глобального `ReadableStream` |
| `renderToSimpleStream(app, ctx, options)` | `SimpleReadable` (`push`/`destroy`) | кастомный транспорт |

`ctx` — тот же SSR-контекст: телепорты и прочие данные, собранные по ходу рендера.

## Что даёт по метрикам

- **TTFB** падает радикально: первый байт уходит после рендера шелла, а не после всего дерева.
- **FCP** улучшается, если в шелле есть стили и скелетон.
- **LCP** зависит от того, попадает ли главный контент в ранние чанки. Если LCP-элемент — под `Suspense` с медленным запросом, стриминг его не ускорит, а иногда ухудшит: браузер может пересчитать layout при вставке позднего блока.
- **INP** сам по себе не меняется, но ранняя разметка даёт пользователю обратную связь раньше.

Ключевая мысль: стриминг не ускоряет рендер, он **перераспределяет** время ожидания.

## Suspense + стриминг

Механика:

1. Рендерер доходит до `<Suspense>` и, если зависимость ещё не разрешилась, отдаёт **fallback** и запоминает место.
2. Остальное дерево продолжает рендериться и отправляться.
3. Когда промис разрешился, сервер дописывает готовую разметку и inline-скрипт, который заменяет fallback на реальный контент.

```vue
<!-- ReviewsList уезжает отдельным чанком через ~800 мс, скелетон — сразу -->
<Suspense>
  <ReviewsList />
  <template #fallback>
    <ReviewsSkeleton />
  </template>
</Suspense>
```

Без `<Suspense>` выигрыш меньше: async-зависимость без границы блокирует свой участок дерева, и экономия сводится к «шелл раньше тела».

## Ограничения

| Ограничение | Суть |
|---|---|
| Статус и заголовки | уходят с первым байтом; `res.status(404)` после flush невозможен |
| Ошибки после flush | нельзя отдать 500-страницу; остаётся дописать error-маркер и обработать на клиенте |
| `Teleport` | контент не попадает в строку автоматически; нужен `ctx.teleports` и отдельная вставка |
| `<head>` | теги, зарегистрированные после flush, доедут только клиентским патчем |
| Порядок | чанки должны идти в порядке рендера; произвольный порядок требует клиентской склейки |
| Сжатие | gzip/brotli буферизуют, если не настроены на поток; кэширование HTML на CDN отключается или усложняется |
| Стейт | `window.__STATE__` дописывается в конце документа — клиент должен дождаться |

Отдельная боль — SEO-краулеры и превью-боты: они не исполняют inline-скрипты, поэтому для них стриминг обычно отключают.

## Nuxt: `experimental.ssrStreaming` (4.5+, экспериментально)

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  experimental: {
    ssrStreaming: {
      // боты получают буферизованный HTML целиком
      botRegex: /googlebot|bingbot|my-internal-crawler/i,
    },
  },
  routeRules: {
    '/no-stream/**': { streaming: false },
  },
})
```

Что важно знать из документации Nuxt:

- шелл с `<head>`, стилями и entry-скриптами уходит сразу, тело доезжает через `renderToWebStream`;
- автоматически **не** стримятся: `ssr: false`-роуты, пререндеренные страницы, роуты с `noScripts`/`cache`/`isr`/`swr`/`redirect`/`streaming: false`, а также запросы, чей user-agent попал в `botRegex`;
- мутации ответа после flush теряются: `setResponseStatus`, `useResponseHeader`, `setHeader` — только до рендера (в плагинах/мидлваре);
- `useHead`/`useSeoMeta` после `await` в `setup()` не попадут в шелл и доедут клиентским патчем;
- острова совместимы со стримингом через teleport-шаблоны, но роуты с `noScripts` падают обратно на буферизованный рендер;
- в dev возможен FOUC: SFC-стили инжектятся JS-модулями, проверяй на `nuxt build && nuxt preview`.

## Пример: Node + `renderToNodeStream`

```ts
// server.ts
import { createServer } from 'node:http'
import { createSSRApp } from 'vue'
import { renderToNodeStream } from 'vue/server-renderer'
import App from './App.vue'

const shellStart = `<!doctype html><html><head>
  <meta charset="utf-8" />
  <link rel="stylesheet" href="/assets/app.css" />
</head><body><div id="app">`

const shellEnd = `</div><script type="module" src="/assets/entry-client.js"></script></body></html>`

createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  // статус уходит здесь же — после этого менять его нельзя
  res.writeHead(200)

  const app = createSSRApp(App)
  const stream = renderToNodeStream(app) // CJS-сборка; для ESM — pipeToNodeWritable

  res.write(shellStart)

  stream.pipe(res, { end: false })
  stream.on('end', () => res.end(shellEnd))
  stream.on('error', (err) => {
    console.error('SSR stream error', err) // заголовки уже отправлены
    res.end()
  })
}).listen(3000)
```

## Пример: edge / Workers через `Response`

```ts
// worker.ts
import { createSSRApp } from 'vue'
import { renderToWebStream } from 'vue/server-renderer'
import App from './App.vue'

export default {
  async fetch(): Promise<Response> {
    const app = createSSRApp(App)
    // ReadableStream отдаём прямо в Response — тело поедет чанками
    return new Response(renderToWebStream(app), {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })
  },
}
```

Для платформ без глобального `ReadableStream` (старые рантаймы) используется пара `TransformStream` + `pipeToWebWritable(app, {}, writable)`.

## Когда включать

- Медленные данные в нижних блоках (отзывы, рекомендации) при быстром шелле.
- Долгий TTFB из-за одного тяжёлого запроса — его прячут под `Suspense`, остальное уходит сразу.
- Не стоит включать: страницы с зависимостью от статус-кода/редиректов, SEO-критичные мета-теги, формируемые позже первого рендера, и сжатие на CDN, которое всё равно буферизует ответ.

## Связанное

- [[Suspense (Experimental)]]
- [[Server-Side Rendering (SSR)]]
- [[Async UI & Hydration]]
- [[Hydration Mismatches (Debugging)]]
- [[Nuxt Server (Nitro) & Modules]]
