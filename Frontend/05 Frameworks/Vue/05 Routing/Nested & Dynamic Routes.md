---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Nested & Dynamic Routes

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1. Вложенные маршруты и named views — стабильный API v4; named views в файловом роутинге через `@view.vue` — новое в v5, в Nuxt — с 4.5.

Вложенность нужна, когда кусок UI повторяется между страницами: сайдбар кабинета, табы профиля, общий каркас админки. Динамические маршруты — когда дерево маршрутов зависит от данных (прав пользователя, модулей, загруженных с сервера).

Схема: как один URL раскладывается по двум-трём вложенным RouterView — родитель, ребёнок и дополнительный named view.

```mermaid
flowchart TD
    U["URL /account/orders"] --> M["router.matched: две записи"]
    M --> P["/account: AccountLayout"]
    M --> C["orders: Orders.vue"]
    P --> V1["RouterView в App.vue"]
    V1 --> L["AccountLayout рендерится целиком"]
    L --> V2["RouterView внутри layout"]
    C --> V2
    V2 --> D["Orders.vue в вид default"]
    L --> V3["RouterView name=helper"]
    C --> V3
    V3 --> H["OrderSummary.vue в вид helper"]
```

## children и вложенный RouterView

```ts
const routes: RouteRecordRaw[] = [
  {
    path: '/user/:id',
    component: () => import('@/layouts/UserLayout.vue'),
    children: [
      // рендерится в <RouterView> внутри UserLayout
      { path: 'profile', name: 'user-profile', component: () => import('@/pages/UserProfile.vue') },
      { path: 'posts', name: 'user-posts', component: () => import('@/pages/UserPosts.vue') },
    ],
  },
]
```

`UserLayout.vue` содержит общую шапку, ссылки на табы и `<RouterView />` — туда роутер рендерит потомка.

`children` — такой же массив записей, вложенность не ограничена. Пути детей **не начинаются со `/`**: `profile` склеится с `/user/:id`. Если начать с `/`, путь станет корневым — компонент останется вложенным, а URL сменится (полезно для layout-маршрутов).

## Пустой path и parent-layout

```ts
const routes: RouteRecordRaw[] = [
  {
    path: '/user/:id',
    component: UserLayout,
    children: [
      // /user/42 → UserLayout + UserHome внутри него
      { path: '', name: 'user', component: () => import('@/pages/UserHome.vue') },
      { path: 'posts', component: () => import('@/pages/UserPosts.vue') },
    ],
  },
  {
    path: '/admin',
    // component отсутствует: <RouterView> «перескочит» родителя,
    // а meta и гарды применятся ко всем детям
    meta: { requiresAuth: true },
    children: [
      { path: '', component: () => import('@/pages/admin/Overview.vue') },
      { path: 'users', component: () => import('@/pages/admin/Users.vue') },
      { path: 'users/:id', component: () => import('@/pages/admin/UserDetails.vue') },
    ],
  },
]
```

Без пустого ребёнка при заходе на `/user/42` внутренний `<RouterView>` пуст — частая причина «пустой страницы». Родитель без компонента нужен, чтобы сгруппировать маршруты по префиксу и общим `meta`/гардам.

> [!tip] Именование: имя вешают на ребёнка с `path: ''`, иначе переход на `/user/42` по имени родителя рендерит пустой `<RouterView>`. Если нужны оба варианта — имя получают и родитель, и пустой ребёнок, но по имени родителя внутренний вид не покажется.

## Named views

Named views — несколько `<RouterView>` на одном уровне, без вложенности DOM. Сам механизм есть с v2/v3, в v4 его API не менялся; новое — конвенции файлового роутинга в v5 (`@view.vue`) и `name@view.vue` в Nuxt 4.5.

```vue
<template>
  <RouterView name="sidebar" />
  <RouterView />
  <RouterView name="footer" />
</template>
```

```ts
const routes: RouteRecordRaw[] = [
  {
    path: '/settings',
    component: SettingsLayout,
    children: [
      { path: 'emails', component: UserEmails }, // только default
      {
        path: 'profile',
        // именно components (во множественном числе)
        components: { default: UserProfile, helper: UserProfilePreview },
      },
    ],
  },
]
```

Вид без имени называется `default`. Вложенные именованные views требуют явных имён на каждом уровне, иначе внутренний `<RouterView>` не найдёт совпадения.

В файловом роутинге v5 вид задаётся суффиксом файла: `index@aux.vue` → `components: { aux: ... }`, `users/_parent@sidebar.vue` → вид у родителя. `index@default.vue` избыточен и помечен deprecated (`VUE_ROUTER_B0033`). В Nuxt 4.5+ та же конвенция `name@view.vue` работает для `<NuxtPage name="sidebar" />`.

## Динамические маршруты

```ts
// добавить корневой маршрут; возвращает функцию удаления
const removeAdmin = router.addRoute({
  path: '/admin',
  name: 'admin',
  component: () => import('@/pages/Admin.vue'),
  meta: { requiresRole: 'admin' },
})

// добавить ребёнка к существующему по имени
router.addRoute('admin', { path: 'users', name: 'admin-users', component: AdminUsers })

// текущий URL не пересчитается сам: пока не перейдём, добавленный маршрут не применится
await router.replace(router.currentRoute.value.fullPath)
```

- `addRoute()` только **регистрирует** запись. Если новый маршрут соответствует текущему адресу, нужен `router.replace()` (не `push`, иначе в истории два одинаковых адреса).
- Внутри гарда навигацию не перезапускают: добавляют маршрут и возвращают `to.fullPath` (редирект) вместо `router.replace()`.
- Удаление: `router.removeRoute('admin')`, функция от `addRoute()` или перезапись записи с тем же именем (имена уникальны); вместе с записью уходят её алиасы и дети. Проверки — `hasRoute()`, `getRoutes()`; в v5 появился `clearRoutes()`.

## Права доступа на addRoute

Типичный сценарий: маршруты «только для админа» живут отдельно и подключаются после логина, а при логауте снимаются.

```ts
// src/router/guards.ts
let removeProtected: (() => void) | null = null

export function syncAdminRoutes(isAdmin: boolean) {
  if (isAdmin && !removeProtected) {
    removeProtected = router.addRoute({
      path: '/admin',
      name: 'admin',
      component: () => import('@/pages/admin/AdminLayout.vue'),
      meta: { requiresAuth: true, requiresRole: 'admin' },
      children: [
        { path: '', redirect: { name: 'admin-dashboard' } },
        { path: 'dashboard', name: 'admin-dashboard', component: () => import('@/pages/admin/Dashboard.vue') },
      ],
    })
  }
  if (!isAdmin && removeProtected) {
    removeProtected() // снимает и детей
    removeProtected = null
  }
}

router.beforeEach(async to => {
  const auth = useAuthStore()
  if (!auth.ready) await auth.fetchMe()
  syncAdminRoutes(auth.isAdmin)

  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
})
```

> [!warning] Не полагайтесь на `addRoute` как на защиту. Пользователь может ввести URL до того, как маршрут появился, а компоненты чанков всё равно лежат в бандле — права проверяются на бэкенде. `addRoute` — про UX и структуру дерева, не про безопасность (см. [[Authentication & Authorization]]).

Удалённый маршрут остаётся в истории: после логаута нужен `router.replace('/')`, иначе «назад» вернёт на страницу, чей record уже удалён.

## Пример: кабинет с табами и админкой

```ts
const routes: RouteRecordRaw[] = [
  {
    path: '/account',
    component: () => import('@/layouts/AccountLayout.vue'), // сайдбар + <RouterView>
    meta: { requiresAuth: true },
    children: [
      { path: '', name: 'account', component: () => import('@/pages/account/Overview.vue') },
      { path: 'orders', name: 'account-orders', component: () => import('@/pages/account/Orders.vue') },
      {
        path: 'orders/:orderId(\\d+)',
        name: 'account-order',
        components: { // два вида на одном адресе: деталь + сводка рядом
          default: () => import('@/pages/account/OrderDetails.vue'),
          helper: () => import('@/pages/account/OrderSummary.vue'),
        },
        props: { default: true, helper: false },
      },
    ],
  },
]
```

```vue
<!-- AccountLayout.vue -->
<template>
  <aside>
    <RouterLink :to="{ name: 'account' }">Обзор</RouterLink>
    <RouterLink :to="{ name: 'account-orders' }">Заказы</RouterLink>
  </aside>
  <main>
    <RouterView />
    <RouterView name="helper" />
  </main>
</template>
```

## Связанное

- [[Route Records, Params & Query]]
- [[Programmatic Navigation]]
- [[Navigation Guards]]
- [[Typed Routes (unplugin-vue-router)]]
- [[Authentication & Authorization]]
