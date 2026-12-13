---
type: decision
tags:
  - vue/decision
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Решение: TanStack Query vs Pinia Colada vs fetch

Серверное состояние отличается от клиентского: у него есть свежесть, дубли, инвалидация и повторные заходы на экран. `fetch` в composable решает только «получить один раз», TanStack Query и Pinia Colada добавляют кэш по ключам, дедупликацию и фоновое обновление. Выбор между библиотеками — вопрос стека (Pinia и Nuxt или нет) и требуемой глубины API.

> [!info] Актуально на декабрь 2026: `@tanstack/vue-query` **5.108.7**, `@pinia/colada` **2.0.3** (требует Pinia 4.1.0, ESM-only), Vue 3.5.47. Data loaders роутера — экспериментальная часть Vue Router 5.

Схема: сначала проверяется, нужны ли данные в двух и более местах. Если нет — достаточно `fetch` или `useAsyncData`; если да — развилка идёт по стеку: Nuxt плюс Pinia ведут к Colada, остальное — к TanStack Query.

```mermaid
flowchart TD
  Q0["одни и те же данные<br/>нужны в двух местах?"] -->|"нет"| Q1["нужен SSR<br/>для этих данных?"]
  Q1 -->|"да"| R1["Nuxt: useAsyncData<br/>или useFetch"]
  Q1 -->|"нет"| R2["fetch в composable<br/>с AbortController"]
  Q0 -->|"да"| Q2["проект на Pinia<br/>и Nuxt?"]
  Q2 -->|"да"| R3["Pinia Colada"]
  Q2 -->|"нет"| R4["TanStack Query"]
```

## Контекст

Три подхода отвечают на разные вопросы:

- **`fetch` в composable** — «как получить данные». Всё остальное (кэш, гонки, отмена, инвалидация) пишется руками.
- **TanStack Query** — отдельный `QueryClient` и `VueQueryPlugin`, кэш с ключами, `staleTime`/`gcTime`, мутации, бесконечные списки, DevTools, SSR через `dehydrate`/`hydrate`.
- **Pinia Colada** — тот же класс задач, но внутри Pinia: `useQueryCache()` работает через активный Pinia, плагин ставится после `createPinia()`, в Nuxt есть `@pinia/colada-nuxt`, а роутер умеет `defineColadaLoader()`.

В Nuxt есть четвёртый вариант, который часто забывают: `useAsyncData`/`useFetch` уже дают кэш на время жизни приложения, дедупликацию по ключу и перенос данных в payload без повторного запроса при гидрации. Для страницы, которая просто грузит свои данные, библиотека не нужна.

Важная граница: Pinia **не** заменяет кэш запросов. У стора нет `staleTime`, нет автоматической инвалидации по ключу и нет дедупликации одновременных вызовов — всё это придётся писать самому.

## Критерии

| Критерий | TanStack Query 5.108.7 | Pinia Colada 2.0.3 | `fetch` в composable |
|---|---|---|---|
| Кэш по ключам | да | да | нет, писать самому |
| Свежесть и сборка мусора | `staleTime`, `gcTime` | `staleTime`, настройки кэша | нет |
| Дедупликация запросов | да | да | нет |
| Инвалидация | `invalidateQueries({ queryKey })` | `invalidateQueries({ key })` | вручную |
| Мутации и оптимистичные обновления | да, richest API | да, `onMutate`, `onSettled` | вручную |
| Ретраи | настраиваются, по умолчанию три попытки | настраиваются | вручную |
| Отмена запроса | `signal` в `queryFn` | `signal` в `query` | `AbortController` |
| Обновление при фокусе окна | по умолчанию включено, настраивается | настраивается | нет |
| Бесконечные списки | `useInfiniteQuery` | уточняй в документации 2.0.3 | вручную |
| SSR-гидрация | `dehydrate`/`hydrate` | через Nuxt-модуль и Pinia | payload Nuxt |
| Data loaders Vue Router | вручную через `ensureQueryData` | `defineColadaLoader()` | `defineBasicLoader()` |
| DevTools | Vue Query Devtools | отдельная панель Colada | нет |
| Зависимости | собственный провайдер | Pinia 4 (ESM-only) | ноль |
| Размер бандла | больше | меньше | ноль |
| Кривая обучения | выше: ключи, опции, мутации | средняя: знакомый Pinia | низкая |

## Стоимость и риски

### TanStack Query

- **Свой клиент.** `QueryClient` создаётся один раз на приложение, в SSR — на запрос. Забыли — данные пользователей смешаются.
- **Гидрация.** `dehydrate(queryClient)` на сервере, `hydrate(queryClient, state)` на клиенте: нужно сериализовать состояние в HTML и не потерять его при стриминге.
- **Ключи.** Форма ключа — часть контракта: `['orders']` и `['orders', { page: 2 }]` дают разные записи. Ошибка в ключе = лишние запросы или чужие данные на экране.
- **Объём API.** Много опций, и их надо знать команде; часть поведения по умолчанию (ретраи, обновление при фокусе) удивляет.
- **Плюсы.** Зрелая библиотека, DevTools с историей запросов, `useInfiniteQuery`, гибкие мутации, предсказуемая SSR-схема.

### Pinia Colada

- **Привязка к Pinia.** Тянет Pinia 4 (ESM-only), порядок установки плагинов важен; в проекте без Pinia это лишняя зависимость.
- **Меньше экосистемы.** Материалов и примеров меньше, отдельные возможности TanStack отсутствуют или называются иначе — сверяйтесь с документацией версии.
- **Свои DevTools.** Отдельная панель, не встроена в Vue Query Devtools.
- **Плюсы.** Нет второго провайдера, `useQueryCache()` рядом со сторами, `defineColadaLoader()` для роутера, нативная SSR-интеграция в Nuxt, плагины Pinia.

### `fetch` в composable

- **Гонки.** Два быстрых изменения фильтра — два запроса; ответ первого может прийти позже и перезаписать свежие данные, если не отменять предыдущий.
- **Дубли.** Каждый компонент тянет своё; на странице с шестью виджетами — шесть одинаковых запросов.
- **Инвалидация.** После мутации надо вручную сказать всем экранам «перечитай» — обычно через глобальный счётчик или событие.
- **Состояние.** `isPending`, `error`, `data`, повторный заход на страницу — всё пишется заново в каждом компоненте.
- **Плюсы.** Ноль зависимостей, полный контроль, идеально для одного запроса или для серверных вызовов в Nuxt через `$fetch`.

## Когда НЕ использовать

### TanStack Query — не использовать, если

- на весь проект два-три запроса без повторных заходов: библиотека дороже задачи;
- проект на Nuxt, где страница грузит свои данные: `useAsyncData` уже даёт кэш и payload;
- уже используется Colada и её возможностей хватает — две библиотеки кэша в одном приложении создают два источника истины;
- нужен минимальный бандл (встраиваемый виджет, лендинг).

### Pinia Colada — не использовать, если

- в проекте нет Pinia и не планируется: ставить стор ради кэша — лишний слой;
- нужна максимальная экосистема, примеры и DevTools с историей запросов — TanStack зрелее;
- нужны специфические возможности TanStack (например, тонкая настройка бесконечных списков) — сверяйтесь с паритетом версий;
- SSR-схема уже построена на `dehydrate`/`hydrate` TanStack — миграция ради миграции не окупается.

### `fetch` в composable — не использовать, если

- одни и те же данные нужны на нескольких экранах и должны обновляться после мутаций;
- есть фильтры, пагинация и быстрые переключения — нужна отмена и дедупликация;
- требуется офлайн-поведение или повторные попытки;
- экран с десятью независимыми запросами, между которыми есть зависимости.

## Рекомендация по сценариям

| Сценарий | Выбор | Почему |
|---|---|---|
| Одна загрузка на страницу без повторных заходов | `fetch` в composable или `useAsyncData` | библиотека не окупается |
| Список с фильтрами и пагинацией | TanStack Query | кэш по ключу, `keepPreviousData` |
| Бесконечная лента | TanStack Query (`useInfiniteQuery`) | готовая механика страниц |
| SSR-каталог в Nuxt | `useAsyncData` или TanStack с `hydrate` | данные в payload, без двойного запроса |
| Nuxt плюс Pinia плюс data loaders | Pinia Colada | `defineColadaLoader`, один провайдер |
| Мутации с оптимистичным UI | TanStack или Colada | `onMutate` и откат |
| Админка с виджетами | TanStack Query | дедупликация и общий кэш |
| Виджет на чужой странице | `fetch` | ноль зависимостей |
| Проект без Pinia | TanStack Query | не тянуть Pinia ради кэша |
| Серверный вызов в Nuxt | `$fetch` в `server/api` | типизация и общий код |

## План перехода: `fetch` → TanStack Query

- [ ] Вынести API-слой: чистые функции вида `(id: string, signal: AbortSignal) => Promise<User>`, без refs и без состояния.
- [ ] Создать фабрику ключей, чтобы ключи не собирались в каждом компоненте по-своему.
- [ ] Создать `QueryClient` с явными дефолтами: `staleTime`, `gcTime`, `retry`, `refetchOnWindowFocus`.
- [ ] Заменить локальные `isLoading`/`error` на `isPending`/`isError`/`isFetching`.
- [ ] Мутации перевести на `useMutation` с `onSuccess` и `invalidateQueries` по префиксу ключа.
- [ ] Для SSR добавить `dehydrate` на сервере и `hydrate` на клиенте; в Nuxt — `useAsyncData` поверх `queryClient.ensureQueryData`.
- [ ] Подключить DevTools на dev-сборке.
- [ ] Удалить ручные кэши и счётчики «перечитай», которые появились как костыли.

Фабрика ключей и запрос:

```ts
// queries/orders.ts
import { useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import { getOrders } from '@/api/orders'
import type { Order } from '@/api/types'

export const orderKeys = {
  all: ['orders'] as const,
  list: (page: number) => [...orderKeys.all, 'list', { page }] as const,
  detail: (id: string) => [...orderKeys.all, 'detail', id] as const,
}

export function useOrders(page: Ref<number>) {
  return useQuery({
    queryKey: computed(() => orderKeys.list(page.value)),
    queryFn: ({ signal }) => getOrders(page.value, { signal }),
    staleTime: 30_000,
    placeholderData: (previous: Order[] | undefined) => previous,   // не мигать при смене страницы
  })
}
```

`QueryClient` с дефолтами:

```ts
import { QueryClient } from '@tanstack/vue-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})
```

Если проект уже на Nuxt и Pinia, тот же сценарий на Colada короче: `useQuery({ key: () => orderKeys.list(page.value), query: ({ signal }) => getOrders(...) })`, а инвалидация — `useQueryCache().invalidateQueries({ key: ['orders'] })`. Порядок установки: `app.use(createPinia())`, затем `app.use(PiniaColada)`.

## Что проверить в своём проекте

| Проверка | Как | Что искать |
|---|---|---|
| Сколько экранов дергают один endpoint | `rg "api/orders" src` | больше двух — пора кэшировать |
| Дубли запросов | вкладка Network при переходах | повторные одинаковые запросы |
| Есть ли отмена | `rg "AbortController" src` | гонки при смене фильтров |
| Инвалидация после мутаций | поиск ручных `refetch` и счётчиков | костыли вместо кэша |
| SSR | есть ли `dehydrate`/`hydrate` | данные теряются при гидрации |
| Размер бандла | анализатор сборки, не память | библиотека кэша в виджете на два запроса |
| Nuxt-страницы | `rg "useAsyncData" app`, затем `useFetch` | библиотека дублирует то, что уже есть |

## Связанное

- [[TanStack Query (Vue Query)]] — ключи, запросы, мутации, SSR-гидрация.
- [[Pinia Colada (Official Async State)]] — кэш внутри Pinia и data loaders.
- [[Data Fetching Fundamentals]] — что вообще значит «серверное состояние».
- [[Cache Invalidation & Optimistic Updates]] — стратегии инвалидации и отката.
- [[Nuxt Fetching (useFetch, useAsyncData)]] — встроенный кэш Nuxt и payload.
