---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# GraphQL (Apollo Client & urql)

> [!info] Актуально на декабрь 2026: @apollo/client **4.3.11** + @vue/apollo-composable **5.0.0-beta.1** (бета, переписана под Apollo Client 4). urql: `@urql/vue` + `@urql/exchange-graphcache` для нормализованного кэша.

GraphQL даёт клиенту один эндпоинт и язык запросов: компонент описывает нужные поля, сервер возвращает ровно их. Плата — клиент с нормализованным кэшем и кодогенерация типов; выигрыш — меньше round-trip и отсутствие «толстых» REST-ответов. В Vue два рабочих варианта: Apollo (тяжёлый, с нормализованным кэшем) и urql (легче, кэш по документам).

## Apollo Client 4

В Apollo Client 4 ядро (`ApolloClient`, `InMemoryCache`, `HttpLink`, `gql`) живёт в корне пакета, а React-слой вынесен в `@apollo/client/react`. Для Vue React-часть не нужна — только `@vue/apollo-composable`.

```ts
// apollo.ts
import { ApolloClient, HttpLink, InMemoryCache } from '@apollo/client'
import { DefaultApolloClient } from '@vue/apollo-composable'
import { provide } from 'vue'

export const apolloClient = new ApolloClient({
  link: new HttpLink({ uri: '/graphql', credentials: 'same-origin' }),
  cache: new InMemoryCache(),
})

// в корневом компоненте или setup приложения
provide(DefaultApolloClient, apolloClient)
```

## Запросы, мутации, фрагменты

```vue
<script setup lang="ts">
import { gql, useQuery } from '@vue/apollo-composable'
import type { Order } from '@/graphql/types'

const props = defineProps<{ id: string }>()

const GET_ORDER = gql`
  query GetOrder($id: ID!) {
    order(id: $id) {
      id
      status
      total
      customer { id name }
    }
  }
`

const { result, loading, error, refetch } = useQuery<{ order: Order }>(
  GET_ORDER,
  () => ({ id: props.id }),
)
</script>

<template>
  <div v-if="loading">Загрузка…</div>
  <div v-else-if="error">Ошибка: {{ error.message }}</div>
  <OrderCard v-else-if="result?.order" :order="result.order" />
</template>
```

Фрагменты описывают повторяющийся набор полей и позволяют кэшу обновлять все запросы, где встречается тот же объект:

```ts
const ORDER_FIELDS = gql`
  fragment OrderFields on Order {
    id
    status
    total
  }
`
```

Типы для `gql`-документов генерирует GraphQL Codegen (`@graphql-codegen/typescript` + `typescript-vue-apollo` или `client-preset`): вручную писать `Order` под схему — гарантированный дрейф.

Мутация:

```ts
import { useMutation } from '@vue/apollo-composable'

const { mutate, loading: saving, onDone, onError } = useMutation(UPDATE_ORDER)

onDone(({ data }) => {
  // кэш уже обновлён по id — отдельный refetch обычно не нужен
  console.log(data?.updateOrder.status)
})

onError((e) => console.error(e.graphQLErrors, e.networkError))
```

Подписки в Apollo — `useSubscription(ORDER_UPDATED, () => ({ id }))` поверх `GraphQLWsLink` (пакет `graphql-ws`); результат приходит тем же `result`-ref.

## Нормализованный кэш

Apollo хранит не ответы, а **объекты**: `InMemoryCache` разбирает ответ по `__typename` + `id` (или `keyFields`) и складывает в плоскую таблицу. Запрос — это набор ссылок на записи.

Что это даёт:

- Обновление `Order:42` в одной мутации автоматически обновляет все запросы, где этот заказ встречается.
- Дублирование данных исчезает: один объект — одна запись.
- `typePolicies` управляют тем, как поля читаются и сливаются: `keyArgs` отделяет пагинацию от фильтров, `merge` задаёт стратегию объединения списков.

```ts
new InMemoryCache({
  typePolicies: {
    Query: {
      // пагинация: страницы складываются, а не перезаписывают друг друга
      feed: { keyArgs: ['filter'], merge: (old: Item[] = [], next: Item[]) => [...old, ...next] },
    },
    Order: { keyFields: ['id'] },
  },
})
```

> [!warning] Нормализация ломается на объектах без `id` (или с `id`, который меняется). Для таких сущностей задают `keyFields: false` и `merge` вручную, иначе кэш начнёт плодить дубликаты и терять обновления.

## Ошибки

У GraphQL два независимых канала ошибок:

- `networkError` — запрос не дошёл или сервер ответил не по протоколу (500, обрыв, CORS).
- `graphQLErrors` — ответ 200 с массивом `errors`: часть полей не резолвилась, сработал guard, упал резолвер.

`errorPolicy` решает, что делать с частичным ответом: `'none'` (по умолчанию) считает такой ответ ошибкой, `'all'` отдаёт и `data`, и `error`. Для дашбордов, где один блок может упасть, `'all'` практичнее.

## urql

urql — более лёгкая альтернатива: клиент собирается из обменников (exchanges), по умолчанию кэш документный, нормализация — отдельным пакетом.

```ts
// main.ts
import urql, { cacheExchange, fetchExchange } from '@urql/vue'

app.use(urql, {
  url: '/graphql',
  exchanges: [cacheExchange, fetchExchange],
  fetchOptions: () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token') ?? ''}` },
  }),
})
```

```ts
import { gql, useQuery, useMutation } from '@urql/vue'

const { data, fetching, error } = useQuery<{ orders: Order[] }>({
  query: gql`
    query Orders($status: String) {
      orders(status: $status) {
        id
        status
        total
      }
    }
  `,
  variables: () => ({ status: status.value }),
})

const { executeMutation } = useMutation(UPDATE_ORDER)
```

- `cacheExchange` — кэш по документу: одинаковые документ+переменные берутся из кэша, но объект не нормализуется между запросами.
- `graphcache` (`@urql/exchange-graphcache`) добавляет нормализацию, `updates`/`optimistic` и инвалидацию.
- `useSubscription` работает через `subscriptionExchange` (обычно `graphql-ws`).
- Размер и API меньше, чем у Apollo; меньше «магии» — больше ручной настройки кэша.

## Когда GraphQL оправдан

| Ситуация | GraphQL | REST |
|---|---|---|
| Много клиентов с разными наборами полей | да | нет |
| Агрегация 5+ сервисов за одним шлюзом | да | через BFF |
| Простой CRUD, 10–20 эндпоинтов | нет | да |
| Нужен HTTP-кэш CDN и `ETag` | нет | да |
| Файлы, стриминг, отдача бинарников | нет | да |
| Быстрый прототип без кодогенерации | нет | да |

## Схема: путь ответа в нормализованный кэш

Схема показывает, почему после мутации не нужен `refetch`: изменилась запись объекта, а все запросы, ссылающиеся на неё, перерисовались сами.

```mermaid
flowchart TD
    A["useQuery: документ + переменные"] --> B{"Все поля есть в кэше?"}
    B -->|"да"| C["Рендер без сети"]
    B -->|"нет"| D["POST /graphql"]
    D --> E["Ответ: объекты с __typename и id"]
    E --> F["Нормализация в записи: Order:42, User:7"]
    F --> G["Обновление подписчиков запроса"]
    G --> C
    G --> H["Другие запросы с теми же записями"]
```

## Связанное

- [[TanStack Query (Vue Query)]]
- [[Data Fetching Fundamentals]]
- [[Cache Invalidation & Optimistic Updates]]
- [[WebSockets, Socket.IO & SSE]]
- [[TypeScript with Vue]]
