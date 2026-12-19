---
type: note
tags:
  - vue/router
level: middle
status: experimental
verified: 2026-12-13
vue_version: "3.5.47"
---

# Data Loaders (Vue Router 4.4+)

> [!warning] Data Loaders — **экспериментальный** API. Он пришёл из `unplugin-vue-router` и в Vue Router 5 импортируется из `vue-router/experimental` (Colada-вариант — из `vue-router/experimental/pinia-colada`).

Data Loader — композабл, который грузит данные **до** подтверждения навигации. Логика вынесена из `setup()`, поэтому загрузка не зависит от жизненного цикла компонента: роутер ждёт лоадеры внутри гарда, и `<RouterView>` рендерит страницу уже с данными (без пустого кадра и без `v-if="isLoading"` в шаблоне).

Схема: лоадер выполняется внутри навигации, поэтому компонент получает уже готовые данные и не рисует пустой кадр.

```mermaid
sequenceDiagram
  participant R as Роутер
  participant P as DataLoaderPlugin
  participant L as Loader
  participant A as API
  participant C as Компонент
  R->>P: старт навигации
  P->>L: вызов с to и signal
  L->>A: fetch
  A-->>L: ответ
  L-->>P: data, error или reroute
  alt все неленивые лоадеры готовы
    P-->>R: навигация подтверждена
    R->>C: рендер с готовыми data
  else ошибка или reroute
    P-->>R: отмена и router.onError
  end
```

## Зачем

| Подход | Когда грузим | Минусы |
|---|---|---|
| `onMounted` + fetch | после рендера | мигание пустого состояния, запрос «в никуда» при быстром уходе |
| `<Suspense>` + `async setup` | во время рендера | экспериментальный, гарды не видят загрузку |
| гард вручную | до рендера | дублирование кода, ручные loading/error |
| **Data Loader** | до подтверждения навигации | экспериментальный API |

Что дают лоадеры: параллельные запросы и дедупликацию, `isLoading`/`error` из коробки, отмену по `AbortSignal`, SSR, префетч, `reroute()`.

## Установка

```ts
// src/main.ts
import { createApp } from 'vue'
import { DataLoaderPlugin } from 'vue-router/experimental'
import App from './App.vue'
import { router } from './router'

const app = createApp(App)
app.use(DataLoaderPlugin, { router }) // строго ДО роутера
app.use(router)
app.mount('#app')
```

## defineBasicLoader

Всегда перезапрашивает при навигации.

```vue
<!-- src/pages/users/[id].vue -->
<script lang="ts">
import { defineBasicLoader } from 'vue-router/experimental'
import { getUserById } from '@/api/users'

export const useUserData = defineBasicLoader(
  '/users/[id]',
  async (to, { signal }) => getUserById(to.params.id, { signal }),
  { key: 'user-data' }, // ключ кэша для SSR
)
</script>

<script setup lang="ts">
const { data: user, isLoading, error, reload } = useUserData()
</script>

<template>
  <p v-if="isLoading">Загрузка…</p>
  <p v-else-if="error">{{ error.message }}</p>
  <article v-else>{{ user.name }}</article>
</template>
```

Базовый контракт любого лоадера:

```ts
// data: Ref<T | undefined> · isLoading: Ref<boolean>
// error: Ref<Error | null> · reload: () => Promise<void>
const { data, isLoading, error, reload } = useUserData()
```

## defineColadaLoader

Обёртка над Pinia Colada 2.x: запрос живёт в общем кэше и переиспользуется между страницами.

```ts
// src/queries/users.ts
import { defineQueryOptions } from '@pinia/colada'

export const userQuery = defineQueryOptions((id: string) => ({
  key: ['users', id],
  query: ({ signal }) => getUserById(id, { signal }),
  staleTime: 10_000, // 10 с данные считаются свежими
}))
```

```vue
<script lang="ts">
import { defineColadaLoader } from 'vue-router/experimental/pinia-colada'
import { userQuery } from '@/queries/users'

export const useUserData = defineColadaLoader('/users/[id]', to => userQuery(to.params.id))
</script>

<script setup lang="ts">
const { data: user, status, isLoading, error, reload, refresh } = useUserData()
</script>
```

`reload()` — запрос заново с показом `isLoading`; `refresh()` — мягкое обновление, данные остаются на экране; `status` (`pending` / `success` / `error`) приходит от Colada.

## Опции

| Опция | Смысл |
|---|---|
| `lazy` | не блокировать навигацию; `data` сначала `undefined` |
| `server: false` | пропустить лоадер на SSR (некритичные данные) |
| `key` | ключ кэша для SSR-сериализации |
| `errors` | описание ожидаемых ошибок |

`lazy` принимает и функцию — блокировать при входе на маршрут, но не при смене query: `{ lazy: (to, from) => to.name === from.name }`.

> [!tip] Ленивые лоадеры не управляют навигацией: ошибка не отменяет переход и не попадает в `router.onError` — остаётся в `error`.

## Подключение к странице

**Автоматически** — лоадер экспортируется из лениво-загружаемой страницы. `export const useUserData = ...` обязателен: без экспорта лоадер не будет вызван на навигации.

**Вручную** — через `meta.loaders`:

```ts
{ path: '/settings', component: Settings, meta: { loaders: [useSettings] } }
```

Лоадер на несколько страниц выносят в отдельный файл и **реэкспортируют** из каждой страницы, иначе страницы потянут чужой чанк целиком:

```ts
// src/loaders/issues.ts
export const useProjectIssues = defineBasicLoader('/[projectId]/issues', to =>
  getIssuesByProjectId(to.params.projectId),
)
```

## Статусы, ошибки, отмена

- `data` и `error` обновляются, когда завершились **все** неленивые лоадеры навигации — экран не покажет «полузагруженное» состояние.
- Брошенная ошибка отменяет навигацию и уходит в `router.onError()`; ожидаемые ошибки описывают в опции `errors`.
- `signal` абортится при отмене навигации — передавайте его в `fetch`/`axios`; `reroute('/login')` внутри лоадера работает как `return '/login'` в гарде (бросает исключение, код после неё не выполнится).

## SSR и кэш

- На сервере лоадеры выполняются до рендера; `server: false` отключает ненужные.
- `key` сериализует результат в HTML, чтобы не грузить его повторно при гидрации.
- Basic loader кэша не имеет: каждый переход — новый запрос (дедупликация только внутри одной навигации).
- Colada loader живёт в кэше Pinia Colada: `staleTime`, инвалидация через `useMutation()` → `invalidateQueries({ key: ['users'] })`, отслеживание использованных полей `to`; `refetchOnMount` по умолчанию `false` — навигация уже обновила данные.

В Nuxt модуля нет — плагин регистрируют руками: `plugins/data-loaders.ts` с `defineNuxtPlugin({ dependsOn: ['nuxt:router'], setup(nuxtApp) { nuxtApp.vueApp.use(DataLoaderPlugin, { router: nuxtApp.vueApp.config.globalProperties.$router, isSSR: import.meta.server }) } })`.

## Пример: список + детали

```ts
// src/queries/products.ts
export const productsQuery = defineQueryOptions((page: number) => ({
  key: ['products', 'list', page],
  query: ({ signal }) => getProducts({ page }, { signal }),
  staleTime: 30_000,
}))

export const productQuery = defineQueryOptions((id: string) => ({
  key: ['products', 'item', id],
  query: ({ signal }) => getProduct(id, { signal }),
  staleTime: 60_000,
}))
```

```vue
<!-- src/pages/products/index.vue: список ждёт данные до рендера -->
<script lang="ts">
import { defineColadaLoader } from 'vue-router/experimental/pinia-colada'
import { productsQuery } from '@/queries/products'

export const useProducts = defineColadaLoader('/products', to =>
  productsQuery(Number(to.query.page ?? 1)),
)
</script>

<script setup lang="ts">
const { data, isLoading, error } = useProducts()
</script>

<template>
  <p v-if="isLoading">Загрузка…</p>
  <p v-else-if="error">{{ error.message }}</p>
  <RouterLink v-for="p in data.items" v-else :key="p.id" :to="{ name: '/products/[id]', params: { id: p.id } }">{{ p.title }}</RouterLink>
</template>
```

Деталь (`products/[id].vue`) устроена так же: `defineColadaLoader('/products/[id]', to => productQuery(to.params.id))` — при возврате назад данные берутся из кэша, без спиннера.

## Практика

**Упражнение.** Перенеси загрузку карточки товара из `onMounted` в data loader, чтобы страница рендерилась без пустого кадра. — 30 минут.

**Шаги:**
1. Опиши `defineBasicLoader('/products/[id]', async (to, { signal }) => getProduct(to.params.id, { signal }), { key: 'product' })` в обычном `<script lang="ts">` страницы и экспортируй загрузчик. Вызови его в отдельном `<script setup lang="ts">`. [Пример Vue Router](https://router.vuejs.org/data-loaders/defining-loaders.html).
2. В компоненте деструктурируй `data`, `isLoading`, `error`, `reload` и отрисуй три состояния; кнопку «Повторить» повесь на `reload`.
3. Добавь второй, ленивый лоадер рекомендаций (`lazy: true`) и убедись, что он не блокирует навигацию.
4. Имитируй ошибку API и медленный ответ: проверь, что брошенная ошибка отменяет переход и попадает в `router.onError`, а `signal` абортится при уходе со страницы.
5. Переключись на `defineColadaLoader` для списка и проверь возврат назад без спиннера за счёт кэша.

**Критерий готовности:**
- При медленной сети карточка появляется сразу с данными, без кадра с пустым `<article>`.
- При уходе со страницы запрос отменяется по `signal`.
- Ленивый лоадер не задерживает переход, а его ошибка остаётся в `error`.

**Вопросы для самопроверки.**
1. **Базовый.** Чем loader лучше `onMounted` + `fetch`?
   <details><summary>Ответ</summary>Loader грузит данные до подтверждения навигации: роутер ждёт его, и компонент получает готовые `data`. Нет пустого кадра и запроса «в никуда» при быстром уходе.</details>
2. **Средний.** Что делает опция `lazy` и чем отличается `lazy: true` от функции?
   <details><summary>Ответ</summary>`true` не блокирует навигацию, поэтому `data` сначала `undefined`. Функция блокирует вход на маршрут, но не смену query — например, `lazy: (to, from) => to.name === from.name`.</details>
3. **Продвинутый.** Почему брошенная ошибка лоадера отменяет навигацию, а `error` в шаблоне — нет?
   <details><summary>Ответ</summary>Брошенная ошибка (как и `reroute`) прерывает навигацию и уходит в `router.onError`; ожидаемые ошибки описывают в опции `errors`. Ленивый лоадер не управляет навигацией и оставляет ошибку в `error`, не отменяя переход.</details>

## Связанное

- [[Typed Routes (unplugin-vue-router)]]
- [[Navigation Guards]]
- [[Pinia Colada (Official Async State)]]
- [[Data Fetching Fundamentals]]
- [[Cache Invalidation & Optimistic Updates]]
