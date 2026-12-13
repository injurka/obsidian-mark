---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Pinia Colada (Official Async State)

> [!info] Актуально на декабрь 2026: @pinia/colada **2.0.3**, Pinia 4.1.0 (Colada требует ESM-only Pinia 4). В Nuxt — `@pinia/colada-nuxt`. Data loaders роутера — экспериментальная часть Vue Router 5.

Pinia Colada — официальная надстройка над Pinia для асинхронного состояния: кэш запросов по ключам, мутации, инвалидация и интеграция с data loaders Vue Router. Идейно это TanStack Query, но без отдельного провайдера и с нативным доступом к Pinia-инфраструктуре (devtools, plugins, SSR).

## Зачем при наличии TanStack Query

| Критерий | Pinia Colada | TanStack Query |
|---|---|---|
| Подключение | плагин Pinia (`app.use(PiniaColada)`) | плагин Vue (`VueQueryPlugin`) |
| Доступ к кэшу | `useQueryCache()` через Pinia | `useQueryClient()` через inject |
| Data loaders роутера | `defineColadaLoader()` из коробки | вручную через `ensureQueryData` |
| Devtools | отдельная панель Pinia Colada (Vite/Nuxt DevTools) | Vue Query Devtools |
| Статусы | `state.status` + отдельный `asyncStatus` | `status` + `isPending`/`isFetching` |
| Плагины | система плагинов Pinia | плагины кэша/клиента |

Выбор простой: если приложение уже на Pinia и/или Nuxt с data loaders — Colada даёт меньше склейки. Если нужна максимальная экосистема и devtools с историей запросов — TanStack.

## Установка

```ts
// main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { PiniaColada } from '@pinia/colada'
import App from './App.vue'

const app = createApp(App)

app.use(createPinia())
app.use(PiniaColada, {
  queryOptions: {
    staleTime: 20_000,
  },
})

app.mount('#app')
```

Порядок важен: Colada регистрируется **после** Pinia, иначе `useQueryCache()` не найдёт активный Pinia.

## useQuery

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@pinia/colada'
import { getOrders } from '@/api/orders'

const page = ref(1)

const { state, asyncStatus, refresh, refetch } = useQuery({
  key: () => ['orders', 'list', page.value],
  query: ({ signal }) => getOrders(page.value, { signal }),
  staleTime: 30_000,
})

const orders = computed(() => state.value.data ?? [])
</script>

<template>
  <div v-if="state.status === 'pending'">Загрузка…</div>
  <div v-else-if="state.status === 'error'">Ошибка: {{ state.error.message }}</div>
  <div v-else-if="orders.length === 0">Заказов нет</div>
  <OrderList v-else :orders="orders" />
</template>
```

Два статуса вместо одного:

- `state.status` — состояние **данных**: `pending` (ещё не было ответа), `success`, `error`.
- `asyncStatus` — состояние **вызова**: `idle` или `loading`. Позволяет отличить первый запрос от фонового обновления.

`refresh()` перезапускает запрос с учётом кэша (свежие данные не перезапрашиваются), `refetch()` игнорирует свежесть и идёт в сеть. Оба дедуплицируют одновременные вызовы.

> [!tip] В шаблоне используй `state`, а не деструктурированные `data`/`error`: `state.status` сужает типы в TypeScript, и `state.error` перестаёт быть `null` в ветке `error`.

## useMutation

```ts
import { useMutation, useQueryCache } from '@pinia/colada'
import { useToast } from '@/composables/useToast'
import { createOrder } from '@/api/orders'
import type { OrderDraft } from '@/api/types'

const queryCache = useQueryCache()
const toast = useToast()

const { mutate, mutateAsync, asyncStatus } = useMutation({
  mutation: (draft: OrderDraft) => createOrder(draft),
  onSuccess: () => {
    toast.success('Заказ создан')
  },
  onSettled: () => queryCache.invalidateQueries({ key: ['orders'] }),
})
```

- `mutate` глотает ошибку и пишет её в состояние мутации; `mutateAsync` возвращает промис и требует `try/catch`.
- `onMutate` получает переменные мутации и может вернуть контекст для откатов.
- `onSettled` с `await queryCache.invalidateQueries(...)` держит мутацию в `loading`, пока связанные запросы не перезапросятся.

## Переиспользуемые запросы

`defineQueryOptions()` держит ключ и функцию запроса в одном месте; `defineQuery()` добавляет к этому собственное состояние (как маленький стор).

```ts
// queries/users.ts
import { defineQueryOptions } from '@pinia/colada'
import { getUserById } from '@/api/users'

export const userQuery = defineQueryOptions((id: string) => ({
  key: ['users', 'detail', id],
  query: ({ signal }) => getUserById(id, { signal }),
  staleTime: 60_000,
}))
```

Дальше один и тот же объект используется в `useQuery(userQuery(id))`, в лоадере роутера и при инвалидации — ключ физически один, рассинхронизироваться нечему.

## Data loaders роутера

`defineColadaLoader()` связывает страницу с записью кэша: лоадер выполняется до навигации, а компонент потом читает тот же кэш через `useQuery`.

```ts
// pages/users/[id].vue — блок script рядом с setup ниже
import { defineColadaLoader } from 'vue-router/experimental/pinia-colada'
import { userQuery } from '@/queries/users'

export const useUserData = defineColadaLoader('/users/[id]', (to) => userQuery(to.params.id))
```

```vue
<script setup lang="ts">
const { state, isLoading, refresh } = useUserData()
</script>

<template>
  <div v-if="isLoading">Загрузка…</div>
  <UserCard v-else-if="state.data" :user="state.data" />
</template>
```

Свойства лоадера, которые стоит знать:

- `refetchOnMount` по умолчанию `false`: навигация уже обновила данные, повторный запрос при монтировании не нужен.
- `staleTime` управляет тем, как часто данные обновляются при переходах; `0` — на каждый переход.
- Лоадер отслеживает, какие поля маршрута он прочитал: смена `to.params.id` перезапускает запрос, смена `to.hash` — нет.
- В функцию опций нельзя вставлять `inject()` (`useI18n` и подобное) — она может выполняться повторно вне контекста setup.

## Кэш напрямую

```ts
const queryCache = useQueryCache()

queryCache.getQueryData<Order>(['orders', 'detail', id])
queryCache.setQueryData(['orders', 'detail', id], updatedOrder)
queryCache.invalidateQueries({ key: ['orders'] })            // префикс
queryCache.invalidateQueries({ key: ['orders'], exact: true }) // только точный ключ
await queryCache.cancelQueries({ key: ['orders', 'detail', id] })
```

`invalidateQueries()` помечает записи устаревшими и перезапрашивает **активные**; неактивные обновятся при следующей подписке. Второй аргумент `'all'` заставляет перезапросить и неактивные.

## SSR

В Nuxt подключается `@pinia/colada-nuxt`: он сериализует кэш в payload, и гидрация не вызывает повторных запросов. В ручном SSR кэш нужно сериализовать и восстановить до первого рендера самостоятельно.

## Схема: навигация через лоадер

Схема показывает, почему после перехода страница рендерится без спиннера: данные уже в кэше, а компонент подписывается на готовую запись.

```mermaid
sequenceDiagram
    participant R as Роутер
    participant L as Colada-лоадер
    participant K as Кэш запросов
    participant N as API
    participant C as Компонент
    R->>L: навигация на /users/42
    L->>K: есть свежая запись?
    alt запись свежая
        K-->>L: данные из кэша
    else записи нет или устарела
        L->>N: запрос
        N-->>K: данные
    end
    L-->>R: навигация разрешена
    R->>C: монтирование страницы
    C->>K: useQuery по тому же ключу
    K-->>C: данные без повторного запроса
```

## Связанное

- [[TanStack Query (Vue Query)]]
- [[Data Loaders (Vue Router 4.4+)]]
- [[Data Fetching Fundamentals]]
- [[Cache Invalidation & Optimistic Updates]]
- [[Pinia]]
