---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Nuxt File-Based Routing

> [!info] Актуально на декабрь 2026: Nuxt 4.7.1 (3.x LTS — 3.21.11). С Nuxt 4 структура проекта живёт в `app/`, поэтому страницы лежат в `app/pages/`. Nuxt использует Vue Router под капотом, но добавляет layouts, middleware и свои конвенции.

Каждый `.vue` в `app/pages/` становится маршрутом, имя файла задаёт путь и параметры. Массива `routes` в проекте нет: дерево генерируется при сборке.

Схема: файлы в `app/pages` (в Nuxt 3 — `pages/`) превращаются в записи маршрутов, а те — в дерево, которое рендерит `NuxtPage` после middleware и выбора layout.

```mermaid
flowchart TD
  P["app/pages<br/>index.vue → /<br/>about.vue → /about<br/>posts/[id].vue → /posts/:id<br/>posts/[[slug]].vue → /posts/:slug?<br/>(marketing)/about.vue → /about<br/>parent.vue + parent/child.vue"]
  P --> T["дерево routes генерируется при сборке"]
  T --> MW["сначала middleware и validate"]
  T --> LY["layout из definePageMeta"]
  MW --> NP["NuxtPage рендерит страницу"]
  LY --> NP
```

## pages/ и app.vue

```text
app/
├── app.vue              ← <NuxtPage /> обязателен
└── pages/
    ├── index.vue        → /
    ├── about.vue        → /about
    └── posts/
        └── [id].vue     → /posts/:id
```

```vue
<!-- app/app.vue -->
<template>
  <div>
    <NuxtLink to="/">Главная</NuxtLink>
    <NuxtPage /> <!-- сюда рендерится страница -->
  </div>
</template>
```

Папка `pages/` **опциональна**: без неё (и без `<NuxtPage>`) `vue-router` не попадает в бандл вообще. Форсировать можно через `pages: true` в `nuxt.config`.

> [!warning] У страницы должен быть **один корневой элемент**. Иначе при клиентской навигации она не отрендерится (SSR-версия при этом работает). HTML-комментарий на верхнем уровне тоже считается элементом.

## Динамические маршруты

| Файл | Путь | `route.params` |
|---|---|---|
| `posts/[id].vue` | `/posts/:id` | `{ id: '42' }` |
| `posts/[[slug]].vue` | `/posts/:slug?` | `{ slug: undefined }` или строка |
| `docs/[...slug].vue` | `/docs/:slug(.*)` | `{ slug: ['guide', 'intro'] }` |
| `users-[group]/[id].vue` | `/users-:group/:id` | `{ group, id }` |

Параметры комбинируются со статикой в имени файла (`user-[id]-[tab].vue`), имена — только строчными буквами. `const route = useRoute()` отдаёт `params`, где catch-all приходит массивом.

> [!tip] Именованный родитель приоритетнее вложенного динамического маршрута: для `/foo/hello` файл `foo.vue` выиграет у `foo/[slug].vue`. Чтобы обработать оба адреса, нужны `foo/index.vue` + `foo/[slug].vue`.

## Вложенные маршруты

```text
pages/
├── parent.vue          ← layout + <NuxtPage />
└── parent/
    └── child.vue       → /parent/child
```

В `parent.vue` обязателен `<NuxtPage />` — без него ребёнок не покажется. Проп `page-key` (`:page-key="route => route.fullPath"`, либо `definePageMeta({ key })`) пересоздаёт компонент при смене маршрута: нужно для анимаций и сброса локального состояния. В отличие от Vue Router 5, где родитель внутри папки называется `_parent.vue`, в Nuxt это файл рядом с одноимённой папкой.

## Layouts

```vue
<!-- app/app.vue -->
<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
```

`app/layouts/default.vue` — оболочка с `<AppHeader />` и `<slot />`, куда попадает страница.

```vue
<!-- app/pages/dashboard.vue -->
<script setup lang="ts">
definePageMeta({ layout: 'admin' })
</script>
```

- без указания layout берётся `default.vue`, имя нормализуется в kebab-case;
- у layout обязателен один корневой элемент, и это **не** может быть `<slot />`;
- переключить в рантайме — `setPageLayout('admin')` (с Nuxt 4.5 вместе с `useLayout()`);
- props передаются через `<NuxtLayout :items="items">` и читаются как обычные props.

## Middleware

| Вид | Где | Когда работает |
|---|---|---|
| Анонимный | `definePageMeta({ middleware: to => ... })` | только на этой странице |
| Именованный | `app/middleware/auth.ts` | где указан `middleware: 'auth'` |
| Глобальный | `app/middleware/*.global.ts` | на каждой навигации |

```ts
// app/middleware/auth.ts
export default defineNuxtRouteMiddleware(to => {
  if (!useAuth().isLoggedIn.value) {
    return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`)
  }
})
```

```vue
<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'analytics'] }) // по порядку
</script>
```

- middleware **возвращает** результат, а не вызывает `next()`: `navigateTo()`, `abortNavigation()`, `abortNavigation(error)` или ничего;
- порядок: сначала все глобальные (по алфавиту имени файла), потом массив из `definePageMeta`; для явного порядка — числовые префиксы (`01.setup.global.ts`);
- на SSR при первой загрузке middleware выполняется и на сервере, и на клиенте — `import.meta.server` / `import.meta.client` пропускают лишний прогон; имена нормализуются в kebab-case (`auth/index.ts` → `auth`);
- route middleware ≠ server middleware: последние живут в `server/middleware/` и работают в Nitro.

Валидация параметров — без middleware, через `validate`:

```vue
<script setup lang="ts">
definePageMeta({ validate: route => /^\d+$/.test(String(route.params.id)) })
</script>
```

`false` даёт 404, можно вернуть объект `{ status, statusText }`.

## Route groups

Файлы `pages/(marketing)/about.vue` и `pages/(marketing)/contact.vue` дают `/about` и `/contact` — скобки убирают сегмент из URL — группировка по layout или middleware. С Nuxt 4.3 группы доступны в метаданных: `route.meta.groups // ['marketing']`.

## typedPages

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  experimental: { typedPages: true },
})
```

Включает типизированные `navigateTo()`, `<NuxtLink :to>`, `router.push()` и `useRoute('parent-child')` с типизированными `params`. Флаг по-прежнему экспериментальный.

## Отличие от Vue Router 5 file-based

| | Nuxt 4 | Vue Router 5 (`vue-router/vite`) |
|---|---|---|
| Папка | `app/pages` (Nuxt 4), `pages` (Nuxt 3) | `src/pages` (`routesFolder`) |
| Конфиг страницы | `definePageMeta()` | `definePage()` и/или `<route>` block |
| Родительский layout | `parent.vue` рядом с `parent/` | `_parent.vue` внутри папки |
| Имена маршрутов | из пути через дефис: `parent-child` | путь файла: `/parent/child` |
| Layouts | встроены (`app/layouts`) | руками: `meta` + динамический компонент |
| Middleware | встроены (`app/middleware`) | только гарды роутера |
| Данные | `useFetch` / `useAsyncData`, SSR из коробки | Data Loaders (`vue-router/experimental`) |
| Named views | с 4.5 (`name@view.vue`) | с v5 (`index@sidebar.vue`) |
| Route groups | `(group)/`, `route.meta.groups` | `(group)/` |
| Типы | `experimental.typedPages` | генерируются всегда (`typed-router.d.ts`) |
| Автоимпорты | да (`useRoute`, `navigateTo`, …) | нет, импорт явный |

Переезд с Vue Router 5 на Nuxt — не «добавить плагин», а смена слоя: страницы в `app/pages`, `definePage()` → `definePageMeta()`, гарды → middleware, лоадеры → `useAsyncData`.

## Кастомные маршруты

Если конвенции не хватает, дерево правят хуком `pages:extend(pages)`: в массив можно добавить запись (`{ name, path, file }`) или удалить сгенерированную. Несколько директорий страниц задаются опцией `dirs` — аналог `routesFolder` в Vue Router 5.

## Пример: каталог с middleware

```text
app/
├── layouts/{default,admin}.vue
├── middleware/{01.analytics.global.ts,auth.ts}
└── pages/
    ├── index.vue
    ├── login.vue
    └── catalog/
        ├── index.vue
        └── [slug].vue
```

```vue
<!-- app/pages/catalog/[slug].vue -->
<script setup lang="ts">
definePageMeta({
  layout: 'default',
  middleware: 'auth',
  validate: route => typeof route.params.slug === 'string' && route.params.slug.length > 0,
})

const route = useRoute()
const { data: product, error } = await useFetch(`/api/products/${route.params.slug}`)
</script>

<template>
  <article v-if="product">
    <h1>{{ product.title }}</h1>
    <p>{{ product.description }}</p>
  </article>
  <p v-else-if="error">Товар не найден</p>
</template>
```

## Связанное

- [[Typed Routes (unplugin-vue-router)]]
- [[Nuxt 4 & 5]]
- [[Nuxt Fetching (useFetch, useAsyncData)]]
- [[Nuxt Server (Nitro) & Modules]]
- [[Vue Router 5]]
