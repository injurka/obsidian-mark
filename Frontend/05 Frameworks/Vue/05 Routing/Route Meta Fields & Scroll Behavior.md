---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Route Meta Fields & Scroll Behavior

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1. `meta` — стабильный API v4; `scrollBehavior` стабилен, но в v5 появился экспериментальный `ScrollRestoration` + `useScrollRestoration()` как замена.

Две вещи, которые почти всегда настраивают вместе: `meta` (данные, привязанные к маршруту — права, заголовок, layout) и `scrollBehavior` (куда прокрутить страницу после перехода).

Схема: одна навигация — два независимых потребителя. Гарды, заголовок и layout читают слитый `meta`, а `scrollBehavior` решает, куда прокрутить страницу.

```mermaid
flowchart TD
  N["router.push('/posts/new')"] --> M["matched: родитель и ребёнок"]
  M --> MG["meta: поверхностный merge"]
  MG --> G["beforeEach: гарды из meta"]
  G --> C["навигация подтверждена"]
  C --> T["afterEach: title"]
  C --> L["App.vue: layout из meta"]
  C --> SB["scrollBehavior(to, from, savedPosition)"]
  SB -->|"false"| OFF["не скроллить"]
  SB --> Q1{"savedPosition?"}
  Q1 -->|"да"| B["позиция из истории"]
  Q1 -->|"нет, есть to.hash"| H["скролл к элементу"]
  Q1 -->|"нет и hash нет"| TP["top: 0"]```

## meta: произвольные данные маршрута

```ts
const routes: RouteRecordRaw[] = [
  {
    path: '/posts',
    component: PostsLayout,
    meta: { section: 'blog' },
    children: [
      { path: 'new', component: PostsNew, meta: { requiresAuth: true, title: 'Новый пост' } },
      { path: ':id', component: PostsDetail, meta: { requiresAuth: false, title: 'Пост' } },
    ],
  },
]
```

При совпадении `/posts/new` матчатся **два** route record — родительский и дочерний: `route.matched.length === 2`, а `route.meta` — `{ section: 'blog', requiresAuth: true, title: 'Новый пост' }`, то есть **нерекурсивный** merge от родителя к ребёнку. Слияние поверхностное: если и родитель, и ребёнок задали `meta.filters`, останется значение ребёнка целиком, поэтому вложенные объекты в `meta` как «конфиг с наследованием» использовать не стоит.

## Типизация meta

```ts
// src/types/router.d.ts (файл должен попадать в tsconfig include)
import 'vue-router'
export {}

declare module 'vue-router' {
  interface RouteMeta {
    // все поля опциональны: meta может отсутствовать у любого маршрута
    title?: string
    requiresAuth?: boolean
    requiresRole?: 'admin' | 'manager' | 'user'
    layout?: 'default' | 'auth' | 'blank'
    loaders?: Array<() => unknown>
  }
}
```

После этого `route.meta.title` типизирован, а опечатка в ключе ловится компилятором. Без объявления `RouteMeta` тип — `Record<string | number | symbol, unknown>`, и каждый доступ требует приведения.

## meta в гардах и layouts

```ts
router.beforeEach(to => {
  // вместо to.matched.some(r => r.meta.requiresAuth) — merge уже сделан
  if (to.meta.requiresAuth && !useAuthStore().isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (to.meta.requiresRole && !useAuthStore().hasRole(to.meta.requiresRole)) {
    return { name: 'forbidden' }
  }
})

router.afterEach((to, _from, failure) => {
  if (!failure && to.meta.title) {
    document.title = `${to.meta.title} — Мой сервис`
  }
})
```

Layout через `meta` — типовой паттерн «одно дерево, разные оболочки»:

```vue
<!-- App.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const layouts = { default: DefaultLayout, auth: AuthLayout, blank: BlankLayout } as const
const layout = computed(() => layouts[route.meta.layout ?? 'default'])
</script>

<template>
  <component :is="layout"><RouterView /></component>
</template>
```

`meta` — штатное место для middleware-настроек: роли, feature-флаги, признак «не кэшировать». Data loaders используют его напрямую: `meta.loaders: [useUserData]` — см. [[Data Loaders (Vue Router 4.4+)]].

> [!warning] `meta` не защищает данные: всё описанное доступно в бандле, а компоненты админки лежат в чанках независимо от гарда. Проверка прав — на сервере.

## scrollBehavior

```ts
const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // savedPosition есть только при popstate (кнопки назад/вперёд)
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})
```

Возвращаемое значение — `ScrollToOptions`-подобный объект:

| Поле | Смысл |
|---|---|
| `top` / `left` | координаты; при наличии `el` — **смещение** относительно элемента |
| `el` | CSS-селектор или DOM-элемент; `to.hash` подходит напрямую |
| `behavior` | `'auto'` \| `'smooth'`, если браузер поддерживает |

- `return false`, `null` или `{}` — не скроллить вообще (например, при смене только query).
- Возврат Promise откладывает скролл (удобно дождаться transition); смещение под фиксированную шапку считают из CSS, а не хардкодом:

```ts
scrollBehavior(to) {
  const el = to.hash ? document.querySelector(to.hash) : null
  if (!el) return { top: 0 }
  const offset = parseFloat(getComputedStyle(el).scrollMarginTop || '0')
  return { el, top: offset } // top при наличии el — смещение, а не координата
}
```

> [!warning] Если задан `scrollBehavior`, роутер выставляет `history.scrollRestoration = 'manual'` и берёт восстановление позиции на себя. Не хотите платить за пересчёт layout — не задавайте опцию вовсе, браузер восстановит позицию сам.

## scrollBehavior и KeepAlive

`scrollBehavior` вызывается после подтверждения навигации и обновления DOM, но **до** того, как страница гарантированно дорендерилась. С `<KeepAlive>` компонент берётся из кэша уже «готовым», высота документа меняется позже — скролл к `el` может уехать в пустоту или к неверному месту. Рабочие приёмы:

1. Вернуть Promise и дождаться `nextTick()`/transition.
2. Скроллить не к элементу, а к контейнеру с заранее известной высотой.
3. Использовать экспериментальный API v5, который знает про `KeepAlive`, `<Suspense>` и `Transition`.

```ts
// v5, экспериментально: плагин ставится ДО роутера
import {
  ScrollRestoration, SCROLL_RESTORATION_CAPTURE_DEFAULT, SCROLL_RESTORATION_RESTORE_DEFAULT,
} from 'vue-router/experimental'

app.use(ScrollRestoration, {
  router,
  capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
  restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
})
app.use(router)
```

```ts
// внутри <RouterView> (layout или страница): onRouteRendered() ждёт mount/update,
// резолв <Suspense> и вход out-in <Transition>
import { useScrollRestoration } from 'vue-router/experimental'
useScrollRestoration()
```

Ограничения этого API: позиции хранятся в `sessionStorage` под ключом из history-entry + path + hash, `useScrollRestoration()` нельзя вызывать в корневом `App.vue` вне `<RouterView>`, а сам модуль помечен как экспериментальный и может поменяться.

## Пример: meta + скролл в одном месте

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('@/pages/HomePage.vue'), meta: { title: 'Главная' } },
  {    path: '/docs/:slug(.*)*',
    name: 'doc',
    component: () => import('@/pages/DocPage.vue'),
    meta: { title: 'Документация', layout: 'docs' },
  },
  {
    path: '/account',
    component: () => import('@/layouts/AccountLayout.vue'),
    meta: { requiresAuth: true, layout: 'default' },
    children: [{ path: '', name: 'account', component: () => import('@/pages/Account.vue') }],
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition           // назад/вперёд
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    if (to.path === from.path) return {}              // пагинация/фильтры
    return { top: 0 }
  },
})
```

## Связанное

- [[Navigation Guards]]
- [[Router Setup & createRouter]]
- [[Data Loaders (Vue Router 4.4+)]]
- [[KeepAlive]]
- [[Transitions & TransitionGroup]]
