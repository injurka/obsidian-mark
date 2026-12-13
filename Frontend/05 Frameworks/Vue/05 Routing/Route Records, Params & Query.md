---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Route Records, Params & Query

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1. Типизированные параметры (парсеры) — **экспериментальные**, требуют experimental-резолвера; остальное синтаксис стабилен с v4.

Route record — одна запись в массиве `routes`. Из неё роутер строит регулярное выражение для пути, поэтому всё, что касается параметров, адресов и передачи данных в компонент, задаётся именно здесь.

Схема: как `params` и `query` попадают в компонент — через матчинг пути, `props` записи или `useRoute()`.

```mermaid
flowchart TD
  U["URL /users/42?tab=posts"] --> P["params: id = 42"]
  U --> Q["query: tab = posts"]
  P --> M["Матчинг пути по шаблону :id"]
  Q --> NM["На матчинг не влияет"]
  M --> C["Компонент страницы"]
  NM --> C
  C --> PR{"Как передать в компонент?"}
  PR -->|"props: true"| PT["params целиком в props"]
  PR -->|"props: функция"| PF["Собрать props из route"]
  PR -->|"ничего"| UR["useRoute внутри setup"]
```

## Анатомия route record

```ts
const record: RouteRecordRaw = {
  path: '/users/:id',            // обязателен, кроме случая с children
  name: 'user',                  // уникальное имя для навигации
  component: () => import('@/pages/UserDetails.vue'),
  props: true,                   // params → props компонента
  alias: '/u/:id',               // доп. URL без редиректа
  meta: { requiresAuth: true },  // произвольные данные
  children: [],                  // вложенные маршруты
  beforeEnter: (to, from) => {}, // гард только на этот record
}
```

`redirect` и `component` взаимоисключающи по смыслу: у записи с `redirect` компонент не рендерится (кроме случая `children` + `redirect`, где `component` нужен как контейнер для `<RouterView>`).

## Параметры пути

| Синтаксис | Что матчит | `route.params` |
|---|---|---|
| `/users/:id` | `/users/42` | `{ id: '42' }` |
| `/users/:id?` | `/users`, `/users/42` | `{ id: undefined }` / `{ id: '42' }` |
| `/:orderId(\\d+)` | только цифры | `{ orderId: '25' }` |
| `/articles/:slugs+` | `/a`, `/a/b` (1 и более) | `{ slugs: ['a', 'b'] }` |
| `/articles/:slugs*` | `/`, `/a`, `/a/b` (0 и более) | `{ slugs: [] }` |
| `/:pathMatch(.*)*` | всё, включая `/` | `{ pathMatch: ['a', 'b'] }` |

> [!warning] В строках JS обратный слэш экранируется: регулярка `\d` пишется как `'\\d'`. Вложенные группы внутри regex — только non-capturing `(?:...)`, иначе роутер неправильно вытащит параметр. Greedy `.*` вместе с `*`/`+` в середине пути даёт катастрофически медленный regex — такие параметры ставят в самый конец URL.

`+` и `*` — не квантификаторы regex, а модификаторы параметра: каждый элемент массива = один сегмент. Для именованной навигации на repeatable-параметр **всегда** передаётся массив (`[]` или `null` — убрать параметр).

## params vs query

| | `params` | `query` |
|---|---|---|
| Часть URL | сегменты пути: `/users/42` | после `?`: `/users?tab=posts` |
| Обязательность | зависит от `path` (`:id` обязателен) | всегда опциональны |
| Тип значения | `string` / `string[]` | `string \| null` / `string[]` |
| Влияет на матчинг | да, без него маршрут не совпадёт | нет |
| Передаётся с `path` | **игнорируется** | да |

```ts
router.push({ path: '/users', params: { id: 42 } }) // → /users (params потеряны)
router.push({ name: 'user', params: { id: 42 } })   // → /users/42
router.push({ path: '/users', query: { tab: 'posts' } }) // → /users?tab=posts
```

Правило: есть `name` — используйте `name` + `params`, роутер сам закодирует сегменты. Собираете строку вручную — кодируйте каждый динамический сегмент через `encodeURIComponent`.

## Как читать параметры

```ts
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const id = computed(() => Number(route.params.id))          // params — строки
const tab = computed(() => (route.query.tab as string | null) ?? 'posts')

// компонент переиспользуется при /users/1 → /users/2: нужен watch
watch(() => route.params.id, (next, prev) => {
  if (next !== prev) loadUser(String(next))
})
```

`route.query` может содержать массив (`?tag=a&tag=b` → `['a', 'b']`) и `null` для ключа без значения (`?debug`). Приводите типы явно или парсите query схемой (Zod) в одном месте.

## props: передача параметров в компонент

```ts
const routes: RouteRecordRaw[] = [
  // 1. true — route.params целиком становятся props
  { path: '/users/:id', component: UserDetails, props: true },

  // 2. объект — статические props, удобно для флагов
  { path: '/promo', component: Promo, props: { variant: 'newsletter' } },

  // 3. функция — приведение типов и сборка из query
  { path: '/search', component: SearchPage, props: route => ({ q: String(route.query.q ?? '') }) },

  // 4. named views — props задаются по имени вида
  { path: '/dashboard', components: { default: Dashboard, sidebar: Sidebar }, props: { default: true, sidebar: false } },
]
```

Функция `props` должна быть без состояния: она вызывается только при смене маршрута, а не при изменении реактивных значений.

## alias и redirect

```ts
const routes: RouteRecordRaw[] = [
  // alias: URL остаётся прежним, матчится другой record
  { path: '/', component: Homepage, alias: ['/home', '/start'] },

  // redirect: URL заменяется, record не рендерится
  { path: '/old-dashboard', redirect: '/dashboard' },
  { path: '/legacy/:id', redirect: to => ({ name: 'user', params: { id: to.params.id } }) },
]
```

- `alias` — синоним адреса; для маршрутов с параметрами параметры надо повторить в алиасе (`alias: '/:id'`). Продублированные URL стоит закрывать `canonical`.
- `redirect` — новый адрес в истории; гарды сработают только на целевом маршруте, `beforeEnter` у редиректящего record не вызовется. Вложенный record с `children` + `redirect` обязан иметь `component`.

## Типизированные параметры (v5, экспериментально)

Стабильный роутер отдаёт `string | string[] | null`. В v5 появился слой парсеров: значение парсится на входе и сериализуется обратно при навигации.

```ts
// vite.config.ts: сканирование парсеров + регистрация в типах
VueRouter({ experimental: { paramParsers: { dir: 'src/params' } } })
```

```vue
<!-- src/pages/users/[id=int].vue -->
<script setup lang="ts">
const route = useRoute('/users/[id=int]') // route.params.id: number
</script>
```

| Встроенный парсер | Тип | Поведение |
|---|---|---|
| `int` | `number` | только безопасные целые (`42`, `-1`); `?flag` без значения не матчится |
| `bool` | `boolean` | `true`/`false` без учёта регистра; `?flag` → `true` |
| `string` | `string` | по умолчанию, ничего не делает |

Query-параметры объявляются в `definePage()` (только файловый роутинг):

```vue
<script setup lang="ts">
definePage({ params: { query: {
  page: { parser: 'int', format: 'value', default: 1 }, // ?page=2 → 2
  tag: { parser: 'string', format: 'array' },          // ?tag=a&tag=b → string[]
  active: 'bool',                                     // сокращение
} } })
</script>
```

- `format: 'value'` берёт последнее значение, `'array'` — всегда массив; `default` подставляется, когда ключа нет или парсер бросил `miss()`; `required` вместо `default` — маршрут не матчится без значения;
- свой парсер — модуль `src/params/<name>.ts` с `export const parser = defineParamParser({ get, set })`;
- Standard Schema (Zod/Valibot) работает как парсер, но **односторонне**: обратная сериализация — `String(value)`, годится только если `String(parsed) === original`.

> [!warning] Всё это — часть экспериментального резолвера: API может поменяться. На стабильном `createRouter()` параметры остаются строками.

## parseQuery / stringifyQuery

Если нужны вложенные объекты в query (фильтры, массивы объектов), подменяют парсер целиком — обе опции сразу, иначе `href` разойдётся с `route.query`:

```ts
import qs from 'qs'

export const router = createRouter({
  history: createWebHistory(),
  routes,
  parseQuery: qs.parse,        // вложенные объекты в query
  stringifyQuery: qs.stringify, // обязательно вместе с parseQuery
})
```

Для простых случаев достаточно ручного приведения типов в компоненте.

## Пример: список и деталь

```ts
// src/router/index.ts
const routes: RouteRecordRaw[] = [
  { path: '/articles', name: 'articles', component: () => import('@/pages/ArticlesList.vue') },
  {
    path: '/articles/:slug(.*[^/])', // slug с дефисами, но не пустой
    name: 'article',
    component: () => import('@/pages/ArticleDetails.vue'),
    props: route => ({ slug: String(route.params.slug) }),
  },
]
```

```vue
<!-- ArticlesList.vue: name + params — роутер закодирует slug сам -->
<template>
  <RouterLink
    v-for="a in articles" :key="a.slug"
    :to="{ name: 'article', params: { slug: a.slug }, query: { from: 'list' } }"
  >{{ a.title }}</RouterLink>
</template>
```

## Связанное

- [[Router Setup & createRouter]]
- [[Nested & Dynamic Routes]]
- [[Programmatic Navigation]]
- [[Typed Routes (unplugin-vue-router)]]
- [[Route Meta Fields & Scroll Behavior]]
