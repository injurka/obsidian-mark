---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lazy Loading Routes

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1, Vite 8.4 (Rolldown), webpack 5. В v5 файловый роутинг делает ленивыми все страницы по умолчанию (`importMode: 'async'`).

Ленивый маршрут — это `component`, заданный функцией, возвращающей Promise компонента. Бандлер выносит такой компонент в отдельный чанк, и он скачивается только при первом входе на страницу.

Схема: путь от записи маршрута до скачанного чанка — где статический импорт попадает в entry, а ленивый уезжает в отдельный файл и кэшируется после первого перехода.

```mermaid
flowchart TD
  D["component: () => import()"] --> B["бандлер видит import и режет модуль"]
  B --> C["отдельный чанк в dist/assets"]
  C --> N["первый переход: роутер зовёт загрузчик"]
  N --> R["браузер скачивает чанк"]
  R --> M["модуль кэширован в памяти"]
  M --> V["рендер в RouterView"]
  M --> A["повторный вход: чанк не нужен"]
  S["статический import"] --> S1["код в entry-бандле"]
  S1 --> S2["страница грузится всегда"]
```

## Базовый синтаксис

```ts
// ❌ статический импорт: компонент попадает в основной бандл
import UserDetails from '@/views/UserDetails.vue'
const routes = [{ path: '/users/:id', component: UserDetails }]

// ✅ динамический импорт: отдельный чанк
const routes: RouteRecordRaw[] = [
  { path: '/users/:id', component: () => import('@/views/UserDetails.vue') },
]
```

Роутер вызывает функцию при **первом** переходе на маршрут и дальше использует закэшированный результат — повторных запросов нет. Функция может быть любой, главное — вернуть Promise:

```ts
const SlowPage = async () => {
  const module = await import('@/views/SlowPage.vue')
  return module.default
}
```

> [!warning] Не путайте с `defineAsyncComponent`. Асинхронный компонент как **маршрутный** использовать нельзя: роутеру нужна функция-загрузчик, а `defineAsyncComponent` уже вернул компонент. При этом внутри ленивого маршрута асинхронные компоненты-потомки работают как обычно (см. [[defineAsyncComponent]]).

## Группировка чанков

Иногда нужно, чтобы несколько страниц грузились одним запросом (общий тяжёлый редактор, один раздел).

**webpack** — магический комментарий:

```ts
const UserDetails = () => import(/* webpackChunkName: "group-user" */ '@/views/UserDetails.vue')
const UserDashboard = () => import(/* webpackChunkName: "group-user" */ '@/views/UserDashboard.vue')
const UserEdit = () => import(/* webpackChunkName: "group-user" */ '@/views/UserEdit.vue')
```

**Vite / Rollup / Rolldown** — через `manualChunks`:

```ts
// vite.config.ts
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'group-user': [
            './src/views/UserDetails.vue',
            './src/views/UserDashboard.vue',
            './src/views/UserEdit.vue',
          ],
        },
      },
    },
  },
})
```

> [!tip] Дробите по «разделам», а не по одному компоненту на чанк. Десятки микрочанков дают лишние round-trip'ы; один гигантский чанк — медленный первый вход. Ориентир: стартовый бандл + чанк на крупный раздел + отдельные чанки для тяжёлых виджетов (редактор, графики, карта).

## Prefetch

Ленивая загрузка экономит стартовый вес, но платит задержкой при клике. Prefetch прячет эту задержку.

- **webpack**: `import(/* webpackPrefetch: true */ '...')` — браузер скачает чанк в idle.
- **Vite/Rolldown**: встроенного «prefetch всех маршрутов» нет. Варианты — `modulePreload` для критичных чанков и ручной prefetch по намерению:

```ts
// прогреваем маршрут, когда курсор/фокус попал на ссылку или компонент смонтировался
const loaders: Record<string, () => Promise<unknown>> = {
  checkout: () => import('@/views/Checkout.vue'),
  account: () => import('@/views/Account.vue'),
}

function prefetch(name: keyof typeof loaders) {
  if (idle()) void loaders[name]() // import() кэшируется, повторный вызов бесплатен
}
```

- **Nuxt**: `<NuxtLink>` префетчит компонент и payload страницы, как только ссылка попадает во вьюпорт, — руками ничего делать не нужно.

## Suspense и ленивые маршруты

`<Suspense>` на ленивый маршрут **не срабатывает**: роутер сам решает, когда показать компонент, и делает это вне Suspense-дерева. Документация Vue формулирует прямо: ленивые маршруты «не триггерят `<Suspense>`», но асинхронные компоненты-потомки внутри них — триггерят.

Практический вывод: индикатор загрузки маршрута делайте через `router.beforeEach`/`afterEach` (или `<RouterView v-slot>` c `useLink`/`isNavigationFailure`), а не через Suspense-fallback. Suspense остаётся для `async setup()` и `defineAsyncComponent` внутри страницы — см. [[Suspense (Experimental)]].

## Ошибка загрузки чанка

Классический сценарий: задеплоили новую версию, у пользователя открыта старая вкладка, хэши чанков сменились → `Failed to fetch dynamically imported module` / `ChunkLoadError`. Навигация падает, приложение остаётся работоспособным только в рамках уже загруженного.

```ts
// src/router/index.ts
router.onError(error => {
  const message = String((error as Error)?.message ?? '')
  const isChunkError = /Failed to fetch dynamically imported module|ChunkLoadError|Importing a module script failed/i.test(message)
  if (!isChunkError) return

  // один раз перезагружаем страницу, чтобы подтянуть новый манифест
  const key = 'chunk-reload-at'
  const last = Number(sessionStorage.getItem(key) ?? 0)
  if (Date.now() - last < 10_000) return // защита от цикла перезагрузок

  sessionStorage.setItem(key, String(Date.now()))
  window.location.reload()
})
```

В Vite то же событие приходит глобально — можно перехватить раньше роутера:

```ts
// main.ts
window.addEventListener('vite:preloadError', event => {
  event.preventDefault() // не пробрасывать ошибку дальше
  window.location.reload()
})
```

> [!danger] Безлимитный `reload()` в обработчике чанк-ошибки превращается в бесконечный цикл при реальной поломке сборки (битый CDN, 404 на `assets/*`). Всегда ограничивайте частоту: флаг в `sessionStorage`, счётчик, «показать сообщение и кнопку Обновить».

## Пример: маршруты с группировкой и ленивым тяжёлым виджетом

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  // главная нужна всегда — отдельный лёгкий чанк
  { path: '/', name: 'home', component: () => import('@/pages/HomePage.vue') },
  {
    path: '/checkout',
    name: 'checkout',
    component: () => import('@/pages/CheckoutPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAuth: true, requiresRole: 'admin' },
    children: [
      // один чанк на раздел: админка целиком грузится одним запросом
      { path: '', name: 'admin', component: () => import('@/pages/admin/Dashboard.vue') },
      { path: 'users', name: 'admin-users', component: () => import('@/pages/admin/Users.vue') },
      { path: 'users/:id', name: 'admin-user', component: () => import('@/pages/admin/UserDetails.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/pages/NotFound.vue') },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})
```

```vue
<!-- тяжёлый редактор грузим отдельным чанком, только когда пользователь его открыл -->
<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

const MarkdownEditor = defineAsyncComponent(() => import('@/components/MarkdownEditor.vue'))
</script>

<template>
  <Suspense>
    <MarkdownEditor v-model="text" />
    <template #fallback>Загрузка редактора…</template>
  </Suspense>
</template>
```

Здесь Suspense сработает: внутри маршрута это асинхронный **компонент**, а не ленивый маршрут.

## Что проверить в сборке

- `dist/assets` содержит отдельный чанк на каждый ленивый маршрут;
- в Network при первом клике видно один запрос на чанк (не весь бандл);
- повторный заход на страницу чанк **не** запрашивается (кэш `import()`);
- стартовый JS не содержит кода админки/редактора — проверяется визуально по размеру entry-чанка.

## Связанное

- [[Router Setup & createRouter]]
- [[Code Splitting & Chunking]]
- [[defineAsyncComponent]]
- [[Suspense (Experimental)]]
- [[Vite & Rolldown]]
