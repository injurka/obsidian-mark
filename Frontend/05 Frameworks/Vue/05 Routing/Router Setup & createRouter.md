---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Router Setup & createRouter

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1. API `createRouter()` в v5 совпадает с v4 — файловый роутинг добавляет лишь альтернативный способ получить массив `routes`.

`createRouter()` — единственная точка создания роутера. Он принимает объект опций, внутри которого обязательны `routes` и `history`; всё остальное — настройка сопоставления URL, скролла и классов ссылок.

Схема: порядок инициализации — маршруты и history, плагины, начальная навигация, `isReady()` и только потом `mount()`.

```mermaid
flowchart TD
  R["routes: RouteRecordRaw"] --> CR["createRouter"]
  H["history: web, hash или memory"] --> CR
  CR --> O["scrollBehavior, linkActiveClass, strict"]
  O --> AP["app.use(createPinia())"]
  AP --> UR["app.use(router)"]
  UR --> NAV["Начальная навигация по текущему URL"]
  NAV --> G["Гарды и ленивые чанки"]
  G --> RD["router.isReady()"]
  RD --> MT["app.mount на корневой элемент"]
```

## Опции createRouter

```ts
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('@/pages/Home.vue') },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // позиция скролла при навигации
  scrollBehavior: (to, from, savedPosition) => savedPosition ?? { top: 0 },
  linkActiveClass: 'is-active',
  linkExactActiveClass: 'is-exact-active',
  // ' /Users' не совпадёт с '/users'
  sensitive: false,
  // '/users/' не совпадёт с '/users'
  strict: false,
})
```

| Опция | Тип | По умолчанию | Зачем |
|---|---|---|---|
| `routes` | `RouteRecordRaw[]` | — (обязательна) | дерево маршрутов |
| `history` | `RouterHistory` | — (обязательна) | режим URL/истории |
| `scrollBehavior` | `(to, from, savedPosition) => ...` | нет | управление скроллом, см. [[Route Meta Fields & Scroll Behavior]] |
| `linkActiveClass` | `string` | `router-link-active` | класс активной ссылки |
| `linkExactActiveClass` | `string` | `router-link-exact-active` | класс точной ссылки |
| `sensitive` | `boolean` | `false` | учитывать регистр пути |
| `strict` | `boolean` | `false` | запретить хвостовой `/` |
| `parseQuery` | `(q: string) => LocationQuery` | встроенный | свой парсер query (например, `qs`) |
| `stringifyQuery` | `(q: LocationQueryRaw) => string` | встроенный | обратная операция к `parseQuery` |

`sensitive` и `strict` можно задать и на конкретном маршруте — локальное значение перекрывает глобальное.

## Фабрики history

```ts
import {
  createWebHistory,
  createWebHashHistory,
  createMemoryHistory,
} from 'vue-router'

createWebHistory()        // /users/42
createWebHistory('/app/') // base для деплоя в подпапку
createWebHashHistory()    // /#/users/42
createMemoryHistory()     // URL не трогается вообще
```

| Фабрика | URL | Когда использовать | Минусы |
|---|---|---|---|
| `createWebHistory()` | `/users/42` | обычное SPA, рекомендуется | нужен fallback на `index.html` на сервере, иначе 404 при прямом заходе |
| `createWebHashHistory()` | `/#/users/42` | `file://` (Electron), хостинг без настройки rewrite | плохо для SEO, «решётка» в адресе |
| `createMemoryHistory()` | нет | SSR, тесты, Node, `srcdoc`-iframe | нет истории: `back()`/`forward()` бесполезны, навигацию надо инициировать вручную |

`base` — аргумент фабрики, а не опция роутера (в v3 было наоборот). Значение должно совпадать с базой сборки, иначе ссылки уедут:

```ts
// vite.config.ts: base: '/app/'
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL), // '/app/'
  routes,
})
```

> [!warning] В memory-режиме роутер **не запускает начальную навигацию** сам. После `app.use(router)` нужен `router.push(url)` (на сервере — из запроса), и только потом рендер.

Настройка сервера для HTML5-режима — это всегда «всё неизвестное отдаём в `index.html`»: `try_files $uri $uri/ /index.html` (nginx), `RewriteRule . /index.html` (Apache), `rewrites: [{ source: '/(.*)', destination: '/index.html' }]` (Vercel).

## Подключение к приложению

```ts
// src/main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'

const app = createApp(App)

app.use(createPinia()) // 1. состояние
app.use(router)        // 2. роутер — триггерит начальную навигацию
app.mount('#app')
```

Порядок важен в двух случаях:

- **Pinia раньше роутера** — гарды и лоадеры используют сторы, им нужен активный Pinia.
- **`app.use(DataLoaderPlugin, { router })` раньше `app.use(router)`** — плагин данных подписывается на навигацию, см. [[Data Loaders (Vue Router 4.4+)]].

`app.use(router)` делает две вещи: регистрирует `RouterView`/`RouterLink` глобально и запускает начальную навигацию по текущему URL.

## router.isReady + mount

```ts
// продолжение src/main.ts
await router.isReady() // ждём первый resolve, затем монтируем
app.mount('#app')
```

Зачем ждать:

- **SSR/гидрация** — `createMemoryHistory()` не начинает навигацию сам, без ожидания первый рендер уйдёт на пустой маршрут;
- **переходы** — иначе начальный рендер происходит до резолва маршрута, и `Transition` проигрывает анимацию на первой загрузке;
- **гарды с редиректом** — `isReady()` резолвится уже после `beforeEach`, то есть по итоговому адресу.

`router.isReady()` возвращает Promise и заменяет `onReady()` из v3. Повторные вызовы безопасны.

## Ленивая загрузка маршрутов

```ts
// функция вернёт Promise<компонент>; вызовется один раз, результат кэшируется
{ path: '/dashboard', name: 'dashboard', component: () => import('@/pages/Dashboard.vue') }
```

Это не `defineAsyncComponent` — у `RouterView` свой механизм, см. [[Lazy Loading Routes]]. При файловом роутинге то же самое генерируется автоматически (`importMode: 'async'` по умолчанию).

## Типизация

```ts
import type { RouterHistory, RouteRecordRaw } from 'vue-router'

export interface RouterConfig { history: RouterHistory; routes: RouteRecordRaw[] }
```

Чтобы `useRouter()` возвращал именно ваш инстанс (с кастомными методами или типизированными `push`), его регистрируют в `TypesConfig`:

```ts
// src/main.ts
import { router } from './router'

declare module 'vue-router' {
  interface TypesConfig { Router: typeof router } // типизированный useRouter()
}
```

Для типизированных `name`/`params` из файлов нужен сгенерированный `typed-router.d.ts` (см. [[Typed Routes (unplugin-vue-router)]]), а не ручные аннотации.

## Пример целиком

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('@/pages/HomePage.vue') },
  {
    path: '/users',
    component: () => import('@/layouts/UsersLayout.vue'),
    children: [
      { path: '', name: 'users', component: () => import('@/pages/UsersList.vue') },
      { path: ':id(\\d+)', name: 'user', component: () => import('@/pages/UserDetails.vue'), props: true },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/pages/NotFound.vue') },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
  linkActiveClass: 'nav-link--active',
  strict: false,
  sensitive: false,
})
```

```ts
// src/main.ts
const app = createApp(App)
app.use(createPinia()) // состояние
app.use(router)        // роутер
router.isReady().then(() => app.mount('#app'))
```

> [!tip] `routes` — обычный массив: его можно фильтровать по роли до `createRouter()` или дополнять через `router.addRoute()` после. Второй путь нужен для прав, которые приходят с сервера, — [[Nested & Dynamic Routes]].

## Практика

**Упражнение.** Собери роутер для приложения в подпапке `/app/` с ленивыми маршрутами, 404 и корректным стартом. — 30–40 минут.

**Шаги:**
1. Объяви `routes: RouteRecordRaw[]` с home, вложенным `/users/:id(\d+)` (`props: true`) и catch-all `/:pathMatch(.*)*`.
2. Создай роутер с `createWebHistory(import.meta.env.BASE_URL)`, `scrollBehavior` (`savedPosition ?? { top: 0 }`) и своим `linkActiveClass`.
3. В `main.ts` подключи Pinia и роутер, дождись `await router.isReady()` и только потом монтируй приложение.
4. Собери проект с `base: '/app/'`, открой прямой URL `/app/users/42` и проверь, что сервер отдаёт приложение, а не 404.
5. Переключись на `createMemoryHistory()` в тесте и объясни, почему перед рендером нужен ручной `router.push('/')`.

**Критерий готовности:**
- Прямой заход на `/app/users/42` открывает страницу пользователя.
- Неизвестный путь рендерит `NotFound`, а не пустой экран.
- Начальный рендер происходит после `isReady()`, без анимации перехода на первом кадре.

**Вопросы для самопроверки.**
1. **Базовый.** Зачем передавать `import.meta.env.BASE_URL` в `createWebHistory`?
   <details><summary>Ответ</summary>Base роутера должен совпадать с базой сборки, иначе ссылки и навигация уедут при деплое в подпапку. В Vite значение берут из `base`, чтобы не расходилось.</details>
2. **Средний.** Почему `router.isReady()` вызывают до `mount`?
   <details><summary>Ответ</summary>Промис резолвится после первой навигации, включая гарды, редиректы и загрузку ленивого чанка. Без ожидания первый рендер может уйти на пустой маршрут и запустить лишнюю анимацию.</details>
3. **Продвинутый.** Почему memory history не запускает начальную навигацию сам?
   <details><summary>Ответ</summary>У неё нет URL, который можно прочитать при старте. После `app.use(router)` нужен явный `router.push(url)` — на сервере из запроса, в тесте из сценария — и только затем рендер.</details>

## Связанное

- [[Vue Router 5]]
- [[Route Records, Params & Query]]
- [[Lazy Loading Routes]]
- [[Navigation Guards]]
- [[Pinia]]
