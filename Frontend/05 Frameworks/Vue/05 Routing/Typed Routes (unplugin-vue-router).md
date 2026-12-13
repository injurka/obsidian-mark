---
type: note
tags:
  - vue/router
level: middle
status: experimental
verified: 2026-12-13
vue_version: "3.5.47"
---

# Typed Routes (unplugin-vue-router)

> [!info] Актуально на декабрь 2026: файловый роутинг встроен в `vue-router` 5.7.1 (`vue-router/vite`). Стабильны генерация маршрутов и типов; парсеры параметров и experimental-резолвер помечены экспериментальными.

Идея: маршрут описывается **файлом**, а не записью в массиве. Плагин сканирует `src/pages`, строит `routes` и генерирует `.d.ts` с именами и параметрами, поэтому `router.push({ name })` и `route.params` типизированы без ручных аннотаций.

Схема: файлы страниц проходят через плагин и дают сразу и массив routes, и декларации типов, которыми проверяется push и useRoute.

```mermaid
flowchart TD
  D["src/pages: index.vue, users/[id].vue"] --> PL["vue-router/vite в Vite-конфиге"]
  DP["definePage() или route block"] --> PL
  PL --> G["сканирует файлы и строит routes"]
  G --> R["импорт routes из vue-router/auto-routes"]
  G --> DTS["typed-router.d.ts"]
  DTS --> N["RouteNamedMap: имена как пути"]
  N --> PU["push по name проверяется TS"]
  DTS --> P["params и query типизированы"]
  P --> UR["useRoute отдаёт типы"]
  G --> HMR["handleHotUpdate: без перезагрузки"]
```

## Установка

```ts
// vite.config.ts
import VueRouter from 'vue-router/vite'

export default defineConfig({
  plugins: [
    VueRouter({ dts: 'src/route-map.d.ts' }), // ⚠️ строго ДО vue()
    vue(),
  ],
})
```

```jsonc
// tsconfig.json
{
  "include": ["./src/**/*", "./src/route-map.d.ts"],
  "compilerOptions": { "moduleResolution": "Bundler" },
  "vueCompilerOptions": {
    "plugins": ["vue-router/volar/sfc-route-blocks", "vue-router/volar/sfc-typed-router"]
  }
}
```

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import { routes, handleHotUpdate } from 'vue-router/auto-routes'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes, // массив больше не пишем руками
})

if (import.meta.hot) handleHotUpdate(router) // HMR без перезагрузки страницы
```

Для webpack/Rollup/esbuild — `vue-router/unplugin/{webpack,rollup,esbuild}`. Типы генерируются при первом запуске dev-сервера, файл принято коммитить.

## Соглашения имён

```text
src/pages/
├── index.vue                  → /
├── users/index.vue            → /users
├── users/[id].vue             → /users/:id
├── users/[[tab]].vue          → /users/:tab?
├── articles/[slugs]+.vue      → /articles/:slugs+
├── (admin)/dashboard.vue      → /dashboard (группа, URL не меняется)
├── index@sidebar.vue          → named view "sidebar"
└── users.vue                  → /users + родительский layout для users/*
```

| Файл | Правило |
|---|---|
| `index.vue` | пустой путь (только строчными буквами) |
| `[[id]].vue` | необязательный `:id?` |
| `[[slugs]]+.vue` | `:slugs*` (0 и более) |
| `[...path].vue` | catch-all `:path(.*)` |
| `(group)/` | логическая группа, на URL не влияет |
| `name@view.vue` | named view |
| `users.create.vue` | `/users/create` без вложенного layout |
| `_parent.vue` | родительский layout внутри папки |

Имена маршрутов по умолчанию — сам путь файла (`'/users/[id]'`), переопределяются `getRouteName` в конфиге плагина.

## definePage()

```vue
<!-- src/pages/users/[id].vue -->
<script setup lang="ts">
definePage({
  name: 'user-details',
  alias: ['/u/:id'],
  meta: { requiresAuth: true, title: 'Профиль' },
  props: true,
})

const route = useRoute('/users/[id]')
// route.params.id типизирован, name подсказывается
</script>
```

Альтернатива — custom block с тем же объектом: `<route lang="json">{ "name": "user-details" }</route>` (язык по умолчанию `json5`, есть `json` и `yaml`).

## Типизированные name и params

```ts
// src/route-map.d.ts (фрагмент, генерируется плагином)
declare module 'vue-router/auto-routes' {
  export interface RouteNamedMap {
    '/users/[id]': RouteRecordInfo<
      '/users/[id]', '/users/:id',
      { id: ParamValue<true> },  { id: ParamValue<false> }, never
    >
  }
}
```

```ts
router.push('/users/42')                                     // ✅ строка валидна
router.push({ name: '/users/[id]', params: { id: '42' } })   // ✅
router.push({ name: '/users/[id]', params: {} })             // ❌ TS: id обязателен
router.push({ name: '/user/[id]', params: { id: '42' } })    // ❌ TS: опечатка в имени
```

`useRoute('/users/[id]')` с Volar-плагином `sfc-typed-router` возвращает маршрут именно этой страницы: `route.params.id` типизирован, `route.params.nope` подсвечивается.

## Кастомные парсеры и Standard Schema (экспериментально)

```ts
// vite.config.ts
VueRouter({ experimental: { paramParsers: { dir: 'src/params' } } })
```

```ts
// src/params/month-zod.ts — схема как парсер
import { z } from 'zod'
export const parser = z.coerce.number().int().min(1).max(12)
```

```vue
<!-- src/pages/reports/[month=month-zod].vue -->
<script setup lang="ts">
definePage({
  params: {
    path: { month: 'month-zod' },
    query: { page: { parser: 'int', format: 'value', default: 1 } },
  },
})

const route = useRoute('/reports/[month=month-zod]')
route.params.month // number
</script>
```

Standard Schema односторонняя (нет сериализации назад) и годится только там, где `String(parsed) === original`; для сложного — `defineParamParser({ get, set })`. Всё это требует experimental-резолвера, детали — [[Route Records, Params & Query]].

## Миграция с ручных routes

Было `routes: [{ path: '/users/:id', component: ... }]`, стало `import { routes } from 'vue-router/auto-routes'` и `createRouter({ history: createWebHistory(), routes })`.

Порядок: перенести страницы в `src/pages` и переименовать (`Home.vue` → `index.vue`, `User.vue` → `users/[id].vue`), заменить массив на импорт `routes`, перенести `meta`/`alias`/`props` в `definePage()` или `<route>`, запустить dev-сервер и перезапустить TS-сервер IDE, удалить `unplugin-vue-router` и `unplugin-vue-router/client` из зависимостей, добавить ESLint-глобал `definePage`.

Сосуществование возможно: часть маршрутов из файлов, часть — из `extendRoute`/`insertRoute`/`insertFile` в `beforeWriteFiles` или через `routes.push()` перед `createRouter`.

## Ограничения

> [!danger] В `definePage()` **нельзя использовать переменные**: параметр извлекается на этапе сборки и вырезается из `<script setup>`. Только литералы.

- `beforeEnter` в `definePage()` **не поддерживается** — функция не увидит внешних переменных. Вместо неё: глобальный гард + `meta` либо добавление гарда в рантайме.
- Маршруты, добавленные в рантайме (`routes.push`), не попадают в типы — автодополнения по ним не будет.
- Один layout нельзя объявить дважды (`users.vue` и `users/_parent.vue`) — конфликт `VUE_ROUTER_B0032`; `index@default.vue` избыточен (`VUE_ROUTER_B0033`).
- В `definePage({ path })` и в именах файлов работает только совместимый синтаксис параметров.

## Пример целиком

```text
src/pages/
├── index.vue
├── account/_parent.vue          ← layout с сайдбаром
├── account/index.vue            → /account
├── account/orders/[orderId].vue → /account/orders/:orderId
└── [...path].vue                → 404
```

```vue
<!-- src/pages/account/orders/[orderId].vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

definePage({ meta: { requiresAuth: true, title: 'Заказ' }, props: true })

const route = useRoute('/account/orders/[orderId]')
const orderId = computed(() => route.params.orderId)
</script>

<template>
  <section><h1>Заказ {{ orderId }}</h1></section>
</template>
```

## Практика

**Упражнение.** Переведи три ручных маршрута на файловый роутинг и поймай опечатку в `push` на этапе `vue-tsc`. — 30–40 минут.

**Шаги:**
1. Включи `VueRouter({ dts: 'src/route-map.d.ts' })` до `vue()` в `vite.config.ts` и создай `src/pages/index.vue`, `users/[id].vue`, `[...path].vue`.
2. В `users/[id].vue` добавь `definePage({ meta: { requiresAuth: true } })` и убедись, что meta попала в маршрут.
3. Замени ручной массив на `routes` из `vue-router/auto-routes`, а переходы проверь в двух формах: строкой `/users/42` и объектом `{ name: '/users/[id]', params: { id: '42' } }`.
4. Намеренно сделай опечатку в имени (`/user/[id]`) и пропусти `id` — зафиксируй ошибки TypeScript, затем исправь.
5. Проверь в браузере, что `/users/42` открывает страницу, а неизвестный путь уходит в catch-all.

**Критерий готовности:**
- `bunx vue-tsc --noEmit` падает на опечатке в имени и на отсутствующем `id`.
- После исправления проверка типов проходит без `any`.
- `route.params.id` в странице типизирован, а не `string | string[]`.

**Вопросы для самопроверки.**
1. **Базовый.** Как файл `users/[id].vue` превращается в маршрут и как называется маршрут по умолчанию?
   <details><summary>Ответ</summary>Плагин сканирует `src/pages` и строит маршрут `/users/:id`. Имя по умолчанию — сам путь файла, то есть `/users/[id]`; его можно переопределить через `getRouteName`.</details>
2. **Средний.** Зачем нужен `definePage()` и какие в нём ограничения?
   <details><summary>Ответ</summary>Это макрос для meta, path и alias, который извлекается на этапе сборки. Внутри допустимы только литералы, переменные вырезаются, а `beforeEnter` не поддерживается.</details>
3. **Продвинутый.** Почему маршрут из `router.addRoute()` не получает типизацию?
   <details><summary>Ответ</summary>Типы генерируются из файлов страниц на сборке и попадают в `RouteNamedMap`. Маршрут, добавленный в рантайме, в этот файл не входит, поэтому автодополнения и проверки для него нет.</details>

## Связанное

- [[Vue Router 5]]
- [[Router Setup & createRouter]]
- [[Route Records, Params & Query]]
- [[Data Loaders (Vue Router 4.4+)]]
- [[Nuxt File-Based Routing]]
