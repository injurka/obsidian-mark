---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Nuxt Fetching (useFetch, useAsyncData)

> [!info] Актуально на декабрь 2026: Nuxt **4.7.1** (3.x LTS — 3.21.11). Переписанный типизированный `$fetch` — в 4.6 (opt-in `experimental.routeTypedFetch`), по умолчанию в Nuxt 5.

В Nuxt три инструмента: `$fetch` (запрос), `useAsyncData` (обёртка над произвольной async-функцией) и `useFetch` (обёртка над `$fetch`). Разница не в удобстве, а в том, кто отвечает за перенос данных с сервера в браузер и за дедупликацию.

## useFetch vs useAsyncData vs $fetch

| | `$fetch` | `useAsyncData` | `useFetch` |
|---|---|---|---|
| Что делает | один HTTP-запрос | оборачивает любую async-функцию | `useAsyncData` + `$fetch` |
| Перенос в payload при SSR | нет | да | да |
| Дедупликация по ключу | нет | да | да |
| Блокирует навигацию | нет | да (без `lazy`) | да (без `lazy`) |
| Где вызывать | обработчики, actions, сервер | `setup`, middleware, плагины | `setup`, middleware, плагины |
| Типизация ответа | из серверных роутов | из вашей функции | из URL и `transform` |

Правило: начальные данные компонента — `useFetch`; своя логика (GraphQL-клиент, два запроса, CMS SDK) — `useAsyncData`; действие по клику — `$fetch`.

## Базовый useFetch

```vue
<script setup lang="ts">
import type { Order } from '~/types'

const page = ref(1)

const { data: orders, status, error, refresh } = await useFetch('/api/orders', {
  key: () => `orders:${page.value}`,      // ключ из параметров — своя запись на страницу
  query: { page },                       // ref подставляется и становится watch-источником
  transform: (res: { items: Order[] }) => res.items,
  default: () => [] as Order[],
})
</script>

<template>
  <div v-if="status === 'pending'">Загрузка…</div>
  <div v-else-if="error">Ошибка: {{ error.message }}</div>
  <EmptyState v-else-if="orders.length === 0" />
  <OrderList v-else :orders="orders" />
</template>
```

`await` не меняет серверный HTML: Nuxt всё равно дожидается запроса перед сериализацией. Он меняет поведение **на клиентской навигации**: с `await` переход ждёт данные, без него — происходит сразу, а вы сами обрабатываете `status`.

## Ключи и дедупликация

- `useFetch` генерирует ключ из URL, опций и места вызова. Два одинаковых `useFetch` в разных компонентах получат **разные** ключи и сделают два запроса.
- `useAsyncData` берёт первым аргументом ключ (строку) либо функцию — тогда ключ генерируется по месту вызова.
- Одинаковый явный `key` делает `data`, `error` и `status` **общими** для всех вызовов.

```ts
// оба компонента читают одну запись и один запрос
const { data: user } = await useFetch(`/api/users/${id}`, { key: `user:${id}` })
```

С общим ключом обязаны совпадать `handler`, `deep`, `transform`, `pick`, `getCachedData` и `default` — иначе Nuxt выдаст предупреждение в dev. `server`, `lazy`, `immediate`, `dedupe` и `watch` могут различаться.

Получить данные по ключу вне компонента позволяет `useNuxtData(key)`.

## Опции

| Опция | По умолчанию | Смысл |
|---|---|---|
| `lazy` | `false` | не блокировать навигацию, статус вручную |
| `immediate` | `true` | `false` — не запускать до `execute()` |
| `server` | `true` | `false` — только на клиенте (данные не для SEO) |
| `deep` | `false` | `true` — глубокий reactive вместо shallowRef |
| `dedupe` | `'cancel'` | `'defer'` — не отменять, а отложить повтор |
| `timeout` | — | мс до отмены (с 4.2) |
| `enabled` | `true` | выключатель: `false` блокирует и отменяет запрос (с 4.5) |
| `serialize` | `true` | `false` — не класть данные в `__NUXT_DATA__` (с 4.6) |
| `getCachedData` | payload при гидрации | своя логика кэша (с 3.8) |
| `pick` / `transform` | — | уменьшить payload и преобразовать ответ |

`pick` и `transform` **не** уменьшают сам ответ API — они уменьшают только то, что попадает в payload и в `data`. Экономия трафика на клиенте, не на сервере.

```ts
// данные не нужны на первом экране: не грузим на сервере, не блокируем переход
const { data: comments } = useFetch('/api/comments', { lazy: true, server: false })
```

## Ошибки

`useFetch`/`useAsyncData` не бросают: ошибка приходит в `error`. Бросать нужно самому, если без данных страница бессмысленна.

```ts
const { data, error } = await useFetch<Order[]>('/api/orders')

if (error.value) {
  throw createError({
    statusCode: error.value.statusCode ?? 500,
    statusMessage: 'Не удалось загрузить заказы',
    fatal: true,
  })
}
```

- `fatal: true` показывает страницу ошибки вместо частичного рендера.
- `showError()` используют в обработчиках событий, где `throw` не сработает.
- Ошибки `useFetch` не перехватываются `NuxtErrorBoundary`, потому что они возвращаются, а не бросаются.

## Отмена

```ts
const { data } = await useAsyncData(
  () => `search:${query.value}`,
  (_nuxtApp, { signal }) => $fetch('/api/search', { query: { q: query.value }, signal }),
  { watch: [query] },
)
```

Сигнал приходит вторым аргументом handler-а и отменяется при новой навигации, смене ключа или размонтировании. Передавай его в `$fetch`, иначе запрос доживёт до ответа и обновит уже неактуальное состояние.

`enabled: false` (4.5) — более грубый выключатель: пока `false`, не выполняется ничего, а включение не запускает запрос само — нужен `refresh()`.

## Типизированный $fetch (4.6)

В Nuxt 4 типы серверных роутов используются для проверки вызовов, но включаются опционально — меняется вывод типов (`Date` из handler-а на клиенте становится `string`).

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  experimental: {
    routeTypedFetch: true,
    // strictRouteTypes: true — запретить вызовы несуществующих путей
  },
})
```

```ts
// server/api/users.post.ts валидирует { title: string, count: number }
await $fetch('/api/users', { method: 'post', body: { title: 'a', count: 1 } })
await $fetch('/api/users', { method: 'post', body: { title: 'a', count: 'no' } })
//                                                          ^ тип number
```

Внутри это `fetchdts`: набор роутов компилируется в дерево с таблицей точных совпадений, поэтому стоимость проверки растёт от числа вызовов, а не от числа роутов. На проектах с сотнями роутов это снимает `TS2589` и ускоряет `vue-tsc` на порядки.

## Обновление и сброс

```ts
await refreshNuxtData('orders')      // перезапросить конкретный ключ
await refreshNuxtData()              // все активные ключи
clearNuxtData('orders')              // удалить запись из payload
const { data } = useNuxtData<Order[]>('orders')
```

`refresh()` из композабла делает то же для одного вызова; `execute()` — семантический alias для случая `immediate: false`.

## Схема: SSR и гидрация

Схема показывает главное: данные запрашиваются один раз на сервере и переезжают в браузер через payload, поэтому гидрация не вызывает повторного запроса.

```mermaid
sequenceDiagram
    participant B as Браузер
    participant S as Nitro SSR
    participant A as Внутренний API
    B->>S: GET /orders
    S->>A: useFetch, затем $fetch
    A-->>S: JSON
    S->>S: HTML + payload __NUXT_DATA__
    S-->>B: HTML и payload
    B->>B: гидрация, useFetch читает ключ из payload
    Note over B: повторного запроса нет
    B->>S: клиентский переход на /orders/42
    S-->>B: payload нового маршрута
```

## Схема: что выбрать

Вторая схема — выбор инструмента по месту вызова и требованиям к рендеру.

```mermaid
flowchart TD
    A["Нужны данные в Nuxt"] --> B{"Вызов в setup компонента?"}
    B -->|"да"| C{"Простой GET по URL?"}
    C -->|"да"| D["useFetch: ключ, transform, SSR payload"]
    C -->|"нет"| E["useAsyncData: свой клиент или несколько запросов"]
    B -->|"нет"| F["$fetch: обработчик, action, сервер"]
    D --> G["Данные в payload, дедуп по ключу"]
    E --> G
    F --> H["Только этот вызов, без переноса и дедупа"]
```

## Практика

**Упражнение.** Убрать дубли запросов и лишний payload — 25–35 минут.

- Шаги:
  1. Найти два `useFetch` с одинаковым URL в разных компонентах, задать общий `key` и убедиться, что при гидрации уходит один запрос.
  2. Добавить `pick` или `transform` и замерить размер `__NUXT_DATA__` в HTML до и после.
  3. Блок ниже первого экрана перевести на `lazy: true, server: false` и проверить, что клиентский переход не ждёт запрос.
  4. На странице, где без данных нет смысла, бросить `createError({ fatal: true })` при `error.value`.
- Критерий готовности:
  - [ ] В Network при гидрации один запрос вместо двух.
  - [ ] Размер `__NUXT_DATA__` уменьшился, цифры до/после зафиксированы.
  - [ ] Переход на страницу с `lazy` не блокируется, `status` показывает `pending`.

**Вопросы для самопроверки.**

1. **Базовый.** Что переносит в payload `useFetch` и чего не делает `$fetch`?
   <details><summary>Ответ</summary>

   `useFetch` и `useAsyncData` кладут результат в `__NUXT_DATA__` и при гидрации читают его по ключу, поэтому повторного запроса нет. `$fetch` — просто HTTP-запрос: он ничего не переносит, не дедуплицирует и не блокирует навигацию.
   </details>

2. **Средний.** Почему два одинаковых `useFetch` без явного ключа — два запроса?
   <details><summary>Ответ</summary>

   Ключ по умолчанию генерируется из URL, опций и места вызова, чтобы два разных вызова не делили состояние случайно. Разные компоненты дают разные ключи, поэтому дедупликация не срабатывает. Общий явный `key` делает `data`, `error` и `status` общими и оставляет один запрос.
   </details>

3. **Сложный.** Что именно экономят `pick` и `transform` и почему не сервер?
   <details><summary>Ответ</summary>

   Они уменьшают то, что попадает в `data` и в payload, то есть трафик и память клиента и размер HTML. Запрос к API уже выполнен на сервере целиком, поэтому нагрузка на бэкенд и время ответа не меняются — для этого нужен `pick`/фильтр на стороне API.
   </details>

## Связанное

- [[Data Fetching Fundamentals]]
- [[Fetch API, Axios & Ofetch]]
- [[Nuxt 4 & 5]]
- [[Server-Side Rendering (SSR)]]
- [[Nuxt Server (Nitro) & Modules]]
