---
type: hub
tags:
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Async UI & Hydration

Индекс раздела: как Vue отдаёт первую отрисовку (CSR / SSR / SSG / ISR / streaming), как оживляет её на клиенте (hydration, lazy hydration) и где заканчивается SSR и начинаются острова и серверные компоненты.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode), Nuxt 4.7.1. `Suspense`, Nuxt server components и стриминг в Nuxt — **экспериментальные**; `hydrate: hydrateOn*` и `data-allow-mismatch` — стабильные с 3.5.

Схема: два независимых слоя раздела — откуда берётся первый HTML и как он становится интерактивным.

```mermaid
mindmap
  root((Доставка и оживление UI))
    Первый HTML
      CSR
      SSR
      SSG
      ISR и SWR
      Streaming SSR
    Интерактивность
      Полная гидрация
      Ленивая гидрация 3.5
      Islands
      Server components
```

## 🗺 Карта раздела

[[MOC 03 Async UI & SSR]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

| Заметка | О чём | Статус темы |
|---|---|---|
| [[Suspense (Experimental)]] | ожидание async-зависимостей поддерева, fallback, события, `suspensible` | экспериментально в 3.5 |
| [[Client-Side Rendering (CSR)]] | пустой шелл + рендер в браузере, метрики, когда достаточно | стабильно, дефолт Vite SPA |
| [[Server-Side Rendering (SSR)]] | `renderToString`, два входа, гидрация, Pinia, кэш, сервер | стабильно |
| [[Streaming SSR (Vue)]] | `renderToWebStream` / `pipeToNodeWritable`, Suspense + чанки | API стабильны, польза зависит от Suspense |
| ISR / SWR | кэш HTML + фоновая регенерация (`routeRules` в Nuxt); отдельной заметки нет — см. [[Server-Side Rendering (SSR)]] | стабильно в Nuxt |
| [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]] | `hydrateOnVisible/Idle/Interaction/MediaQuery`, Nuxt-пропсы | стабильно с 3.5 |
| [[Hydration Mismatches (Debugging)]] | почему серверный HTML расходится с клиентом и как это ловить | стабильно |
| [[Islands Architecture (Vue)]] | partial hydration, `NuxtIsland`, `.server.vue`, Vue без Nuxt | islands в Nuxt — экспериментально |
| [[Server Components (Vue RSC Experimental)]] | компоненты только на сервере, отличие от SSR | экспериментально, не в стабильном Vue |

## Два независимых слоя

Раздел смешивает две темы, которые часто путают:

1. **Откуда берётся первый HTML** — CSR, SSR, SSG, ISR, стриминг. Это про сервер и сеть: TTFB, FCP, SEO.
2. **Как HTML становится интерактивным** — гидрация, её стратегии, mismatch'и, острова. Это про клиент и main thread: TBT, INP.

Можно иметь SSR без ленивой гидрации, SSG с ленивой гидрацией и CSR без гидрации вообще (там просто `mount`).

## Как это выглядит в HTML

```text
CSR:  <div id="app"></div><script src="/assets/entry.js"></script>
SSR:  <div id="app"><h1>Готовый заголовок</h1></div><script src="/assets/entry.js"></script>
SSG:  то же, что SSR, но HTML собран на билде и лежит на CDN
```

Разница в первом байте и определяет TTFB, FCP и LCP: всё остальное — следствие.

## Как выбрать режим

| Сценарий | Режим | Почему |
|---|---|---|
| Админка, CRM, дашборд за логином | CSR | SEO не нужен, после загрузки всё быстро |
| Лендинг, блог, документация | SSG (+ ISR) | статика с CDN, дешёвый хостинг |
| Каталог с частыми обновлениями | SSR или ISR | свежие данные + индексируемый HTML |
| Персонализация + SEO | SSR | HTML под пользователя на каждый запрос |
| Медленные данные в нижних блоках | Streaming SSR | шелл сразу, тело по готовности |
| Контент с редкими интерактивными виджетами | Islands | почти нулевой JS на странице |
| Тяжёлые серверные зависимости в разметке | Server components | зависимости не попадают в клиентский бандл |

Подробное сравнение режимов — в таблице [[Server-Side Rendering (SSR)]].

## Асинхронный UI

- `defineAsyncComponent` — ленивая загрузка кода компонента; `loadingComponent`, `errorComponent`, `delay`, `timeout`, `suspensible`, `hydrate`. См. [[defineAsyncComponent]].
- `<Suspense>` — единая граница ожидания для всего поддерева; без него каждый компонент рисует свой спиннер. См. [[Suspense (Experimental)]].
- `<Transition>` / `<KeepAlive>` вокруг `Suspense` — порядок вложенности важен, иначе анимации и кэш ломаются.
- Данные: Data Loaders роутера, `useAsyncData`/`useFetch` в Nuxt, TanStack Query / Pinia Colada — они дают `status`/`pending` без Suspense. См. [[Data Loaders (Vue Router 4.4+)]], [[Nuxt Fetching (useFetch, useAsyncData)]], [[TanStack Query (Vue Query)]].

## Гидрация

- **Полная** — весь остров гидрируется на старте; просто, но дорого на больших страницах.
- **Ленивая** (3.5+) — по видимости, простою, вводу или media query. См. [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]].
- **Partial / islands** — интерактивны только отдельные участки, остальное — статический HTML. См. [[Islands Architecture (Vue)]].
- **Mismatch** — расхождение серверной и клиентской разметки; лечится детерминизмом, `useId()` и `onMounted`, а не подавлением. См. [[Hydration Mismatches (Debugging)]].

## Порядок чтения

1. [[Client-Side Rendering (CSR)]] — базовая точка отсчёта и метрики.
2. [[Server-Side Rendering (SSR)]] — как устроен серверный HTML и гидрация.
3. [[Hydration Mismatches (Debugging)]] — первые грабли любого SSR-проекта.
4. [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]] — как не платить за весь JS сразу.
5. [[Suspense (Experimental)]] — границы ожидания и их ограничения.
6. [[Streaming SSR (Vue)]] — TTFB и прогрессивная отдача.
7. [[Islands Architecture (Vue)]] — минимум JS на контентных страницах.
8. [[Server Components (Vue RSC Experimental)]] — куда движется тема.

## Глоссарий раздела

- **TTFB** — время до первого байта ответа.
- **FCP** — первая отрисовка любого контента.
- **LCP** — отрисовка главного контента (обычно hero-блок или заголовок статьи).
- **TBT / INP** — блокировка main thread и отзывчивость на ввод.
- **ISR** — Incremental Static Regeneration: страница кэшируется и перегенерируется по TTL.
- **SWR** — stale-while-revalidate: отдаём кэш, обновляем в фоне.
- **Hydration** — «оживление» серверного HTML клиентским приложением.
- **Island** — независимый интерактивный участок страницы со своим маленьким приложением.

## Чем измерять

- **Lighthouse / PageSpeed Insights** — синтетика, удобно для регрессий в CI.
- **WebPageTest** — медленная сеть и устройство, видно waterfall «HTML → JS → API».
- **Vue DevTools + Performance panel** — стоимость гидрации и лишние ре-рендеры; см. [[Vue DevTools Profiler & Web Vitals]].

## Связанное

- [[Vue]]
- [[Nuxt 4 & 5]]
- [[Performance Optimization]]
- [[Code Splitting & Chunking]]
