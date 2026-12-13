---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# TanStack Query (Vue Query)

> [!info] Актуально на декабрь 2026: @tanstack/vue-query **5.108.7** (Vue 3.5.47). v4 API несовместим: `cacheTime` → `gcTime`, `isLoading` → `isPending`, колбэки убраны из `useQuery`.

TanStack Query — библиотека для **серверного** состояния: кэш по ключам, дедупликация, ревалидация, мутации и SSR-гидрация. Она не заменяет Pinia: клиентское состояние (открыт ли сайдбар) остаётся в сторе, серверное (список заказов) живёт в кэше запросов.

## Установка и QueryClient

```ts
// main.ts
import { createApp } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import App from './App.vue'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,        // 30 с данные считаются свежими
      gcTime: 5 * 60_000,       // 5 мин в памяти без подписчиков
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

createApp(App).use(VueQueryPlugin, { queryClient }).mount('#app')
```

`QueryClient` создаётся **один раз** на приложение (в SSR — один на запрос). Внутри компонента к нему обращаются через `useQueryClient()`.

## useQuery

```ts
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getUser } from '@/api/users'
import type { User } from '@/api/types'

// в <script setup> компонента
const props = defineProps<{ userId: string }>()

const { data, isPending, isError, error, isFetching, refetch } = useQuery({
  queryKey: computed(() => ['users', props.userId] as const),
  queryFn: ({ signal }) => getUser(props.userId, { signal }),
  staleTime: 60_000,
})
```

- `queryFn` получает `QueryFunctionContext` с `signal` — прокидывай его в `fetch`, иначе отмена не сработает.
- `data` — `Ref<User | undefined>`; в шаблоне разворачивается автоматически.
- `isPending` — данных ещё нет; `isFetching` — идёт любой запрос, включая фоновый. Спиннер показывай по `isPending`, индикатор обновления — по `isFetching`.
- `enabled: false` отключает автозапуск (зависимые запросы); `enabled` может быть `computed`.

Все опции в Vue-версии могут быть ref/computed — библиотека разворачивает их и следит за изменениями. Поэтому ключ, собранный из `props.userId`, автоматически перезапросит данные при смене пользователя.

## Ключи запросов

Ключ — единственная идентичность записи в кэше. Массив, сериализуемый в стабильную строку; порядок и состав важны.

```ts
['users']                       // всё про пользователей
['users', 'list', { page: 2 }]  // конкретный список
['users', 'detail', '42']       // конкретный пользователь
```

```ts
// ❌ ключ без параметров: все страницы и фильтры попадут в одну запись
useQuery({ queryKey: ['orders'], queryFn: () => getOrders(page.value) })

// ✅ параметры в ключе: каждая комбинация — своя запись
useQuery({
  queryKey: computed(() => ['orders', { page: page.value, status: status.value }]),
  queryFn: () => getOrders(page.value, status.value),
})
```

Инвалидация работает по префиксу: `invalidateQueries({ queryKey: ['users'] })` затронет и список, и детали. Поэтому иерархию строят сверху вниз — от общего к частному.

## staleTime и gcTime

| Опция | Что означает | Типичное значение |
|---|---|---|
| `staleTime` | сколько данные свежие; в это время нет ревалидации при монтировании и фокусе | справочники 5–30 мин, лента 0–30 с |
| `gcTime` | сколько запись живёт в памяти после отписки последнего компонента | 5–15 мин |
| `refetchOnMount` | перезапрашивать при монтировании, если данные устарели | `true` (по умолчанию) |
| `refetchOnWindowFocus` | перезапрашивать при возврате фокуса в окно | `false` для админок, `true` для лент |
| `retry` | число повторов при ошибке | 1–2, не для 4xx |

## Мутации

```ts
import { useMutation, useQueryClient } from '@tanstack/vue-query'

const queryClient = useQueryClient()

const { mutate, isPending, error } = useMutation({
  mutationFn: (vars: { id: string; name: string }) => updateUser(vars),
  onSuccess: (updated: User) => {
    queryClient.setQueryData(['users', 'detail', updated.id], updated)
    queryClient.invalidateQueries({ queryKey: ['users', 'list'] })
  },
})
```

`onSuccess`/`onError`/`onSettled` есть у **мутаций**; у `useQuery` в v5 их нет — подписка на события кэша делается через `queryClient.getQueryCache().subscribe(...)` или `QueryCache({ onSuccess })`.

Инвалидация — не «сброс», а пометка «устарело»: активные запросы перезапросятся сразу, неактивные — при следующей подписке.

## Оптимистичное обновление

```ts
const { mutate } = useMutation({
  mutationFn: updateUser,
  onMutate: async (vars) => {
    const key = ['users', 'detail', vars.id]
    await queryClient.cancelQueries({ queryKey: key })     // не дать старому ответу перезаписать
    const previous = queryClient.getQueryData<User>(key)
    queryClient.setQueryData<User>(key, (old) => (old ? { ...old, ...vars } : old))
    return { previous, key }
  },
  onError: (_err, _vars, ctx) => {
    if (ctx?.previous) queryClient.setQueryData(ctx.key, ctx.previous) // откат
  },
  onSettled: (_data, _err, vars) => {
    queryClient.invalidateQueries({ queryKey: ['users', 'detail', vars.id] })
  },
})
```

Подробнее про откаты и конфликты — в [[Cache Invalidation & Optimistic Updates]].

## Пагинация

Для постраничного просмотра хватает страницы в ключе плюс `placeholderData: keepPreviousData`, чтобы UI не мигал между страницами. Для «показать ещё» — `useInfiniteQuery`; см. [[Pagination & Infinite Queries]].

```ts
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

const page = ref(1)
const { data, isPlaceholderData } = useQuery({
  queryKey: computed(() => ['orders', 'list', page.value]),
  queryFn: () => getOrders(page.value),
  placeholderData: keepPreviousData,
})
```

## SSR-гидрация

На сервере кэш наполняется, сериализуется и переносится в HTML; на клиенте восстанавливается до первого рендера — компоненты не делают повторных запросов.

```ts
// entry-server.ts — после рендера приложения
import { dehydrate } from '@tanstack/vue-query'
const state = dehydrate(queryClient)

// entry-client.ts — до mount()
import { hydrate } from '@tanstack/vue-query'
if (window.__QUERY_STATE__) hydrate(queryClient, window.__QUERY_STATE__)
```

## Devtools

```ts
// main.ts, только в dev-сборке
import { VueQueryDevtools } from '@tanstack/vue-query-devtools'

app.component('VueQueryDevtools', VueQueryDevtools)
```

Devtools показывают все записи кэша, их статус, количество наблюдателей и историю запросов. Это главный инструмент отладки «почему данные не обновились».

## Схема: запрос и ревалидация

Схема — тайминг: почему при повторном визите пользователь видит контент мгновенно и без спиннера.

```mermaid
sequenceDiagram
    participant C as Компонент
    participant QC as QueryClient
    participant N as queryFn
    C->>QC: useQuery по ключу
    QC->>N: промах кэша
    N-->>QC: данные, dataUpdatedAt = now
    QC-->>C: isPending false, isFetching false
    Note over QC: данные свежие в пределах staleTime
    C->>QC: ремаунт через 10 минут
    QC-->>C: старые данные сразу, isFetching true
    QC->>N: фоновая ревалидация
    N-->>QC: свежие данные
    QC-->>C: тихое обновление, без спиннера
```

## Практика

**Упражнение.** Перевести ручной `useOrders` на `useQuery` и мутацию — 30–40 минут.

- Шаги:
  1. Удалить самодельные `data`/`loading`/`error` refs и заменить `useQuery` с `queryKey: computed(() => ['orders', { page: page.value }])` и `queryFn`, принимающим `signal`.
  2. Выставить `staleTime: 30_000` и `refetchOnWindowFocus: false`; размонтировать и смонтировать компонент в пределах `staleTime` — нового запроса быть не должно.
  3. Добавить `useMutation` с `onSuccess`: `setQueryData` для `['orders', 'detail', id]` и `invalidateQueries({ queryKey: ['orders', 'list'] })`.
  4. Ввести оптимистичное обновление через `onMutate`/`onError` с откатом и проверить тестом, что ответ `500` возвращает прежние данные.
- Критерий готовности:
  - [ ] В devtools одна запись на страницу; при ремаунте в пределах `staleTime` — ноль запросов.
  - [ ] После мутации деталь обновлена без запроса, список ревалидирован.
  - [ ] При ошибке `500` данные откатываются к сохранённому `previous`.

**Вопросы для самопроверки.**

1. **Базовый.** Чем `isPending` отличается от `isFetching`?
   <details><summary>Ответ</summary>

   `isPending` — данных ещё нет вообще, это первый запрос и место для спиннера. `isFetching` — идёт любой запрос, включая фоновую ревалидацию при уже показанных данных; по нему показывают тонкий индикатор обновления, а не пустой экран.
   </details>

2. **Средний.** Почему пагинация без параметров в `queryKey` — баг?
   <details><summary>Ответ</summary>

   Ключ — идентичность записи в кэше. `['orders']` для всех страниц означает одну запись: вторая страница перезапишет первую, а возврат назад покажет чужие данные. Параметры (`page`, фильтры, сортировка`) обязаны входить в ключ, тогда каждая комбинация получает свою запись и свою инвалидацию.
   </details>

3. **Сложный.** Зачем `cancelQueries` в `onMutate`, если `onSettled` всё равно вызывает `invalidateQueries`?
   <details><summary>Ответ</summary>

   Инвалидация помечает данные устаревшими, но уже запущенный запрос может вернуться позже и перезаписать оптимистичное значение старым ответом. `cancelQueries` отменяет такие запросы до подмены кэша; `invalidateQueries` после мутации нужен уже для сверки с сервером, а не для защиты от гонки.
   </details>

## Связанное

- [[Data Fetching Fundamentals]]
- [[Pinia Colada (Official Async State)]]
- [[Pagination & Infinite Queries]]
- [[Cache Invalidation & Optimistic Updates]]
- [[Suspense (Experimental)]]
