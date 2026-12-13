---
type: practice
tags: [vue/practice, vue/router]
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lab 03 — Router and Data: маршрут, гард, загрузка

> [!warning] Актуально на декабрь 2026: `vue-router` 5.7.1; с 5.0.3 `next()` в гардах deprecated — гард возвращает значение. Data Loaders — экспериментальный API (`vue-router/experimental`); стабильная альтернатива — гард + `watch` с `AbortController` или TanStack Query.

Лаборатория собирает страницу профиля целиком: типизированные маршруты, защита `/admin`, данные до подтверждения навигации, честные состояния загрузки и ошибки.

## Цель

Сделать так, чтобы пользователь не видел пустой кадр и «вечную загрузку»: данные приходят до рендера, у ошибки есть выход («Повторить»), а гость не попадает в админку даже по прямой ссылке.

## Контекст

Vue 3.5 + Vue Router 5: `/users/:id` — профиль, `/admin` — только для роли `admin`. API отвечает 404 на удалённого пользователя и 500 при сбое. Заголовок вкладки меняется вместе с маршрутом, скролл сбрасывается наверх.

Схема: гард решает судьбу навигации до загрузки данных.
```mermaid
flowchart LR
  N["навигация"] --> G["authGuard"]
  G -->|"гость"| L["login"]
  G -->|"можно"| D["loader + signal"]
```

## Шаги

### 1. Маршруты и типизация meta

```ts
// src/router/routes.ts
import type { RouteRecordRaw } from 'vue-router'

export const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/pages/LoginPage.vue') },
  { path: '/users/:id(\\d+)', name: 'user', component: () => import('@/pages/UserPage.vue'), props: true, meta: { title: 'Профиль' } },
  { path: '/admin', name: 'admin', component: () => import('@/pages/AdminPage.vue'), meta: { requiresAuth: true, roles: ['admin'], title: 'Админка' } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/pages/NotFoundPage.vue') },
]
```

`RouteMeta` расширяется один раз на проект через `declare module 'vue-router' { interface RouteMeta { requiresAuth?: boolean; roles?: string[]; title?: string } }` — после этого `to.meta.roles` типизирован как `string[] | undefined`, а не `unknown`. Регулярка `(\d+)` не пускает `/users/abc` в профиль — такой путь уйдёт в `not-found`. Сам роутер: `createRouter({ history: createWebHistory(), routes, scrollBehavior: (to, _from, saved) => saved ?? { top: 0 } })`, заголовок — в `router.afterEach(to => { document.title = to.meta.title ?? 'Shop' })`.

### 2. Гард, который возвращает решение

```ts
import type { NavigationGuard } from 'vue-router'
import { useSession } from '@/stores/session'
export const authGuard: NavigationGuard = (to) => {
  const session = useSession()
  if (to.meta.requiresAuth && !session.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } }
  if (to.meta.roles?.length && !to.meta.roles.some(role => session.roles.includes(role))) return { name: 'not-found' }
}
```

Гард ничего не вызывает: `undefined` — пропустить, объект — редирект, `false` — отменить, нехватка роли уводит в `not-found`. `redirect: to.fullPath` вернёт пользователя туда, куда он шёл, после логина. Стор создаётся внутри гарда, поэтому вызов безопасен и в тестах с `createMemoryHistory`.

### 3. Данные до навигации

В `src/main.ts` плагин подключается строго до роутера: `app.use(DataLoaderPlugin, { router })`, затем `app.use(router)`.

```vue
<script lang="ts">
import { defineBasicLoader } from 'vue-router/experimental'
import { getUser } from '@/api/users'

export const useUser = defineBasicLoader('/users/[id]', (to, { signal }) => getUser(String(to.params.id), { signal }))
</script>
```

Лоадер живёт в обычном `<script>` без `setup`: он экспортируется из модуля страницы и выполняется роутером до подтверждения навигации, поэтому компонент получает готовые данные. `signal` приходит от роутера и отменяет запрос, если пользователь ушёл или быстро сменил `id`. Первый аргумент лоадера — путь страницы: в файловом роутинге `[id]`, в ручных маршрутах сверьте синтаксис с документацией вашей версии. В `<script setup>` остаётся `const { data: user, isLoading, error, reload } = useUser()`; 404 `getUser` превращает в `null`, остальные ошибки попадают в `error`.

### 4. Состояния: загрузка, ошибка, пусто

```vue
<template>
  <section :aria-busy="isLoading">
    <p v-if="isLoading" data-testid="loading">Загрузка…</p>
    <p v-else-if="error" role="alert">Не удалось загрузить профиль. <button type="button" @click="reload">Повторить</button></p>
    <p v-else-if="!user" data-testid="empty">Пользователь не найден</p>
    <article v-else><h1>{{ user.name }}</h1><p>{{ user.email }}</p></article>
  </section>
</template>
```

Четыре состояния взаимоисключающие, у каждого есть выход: загрузка — скелетон, ошибка — `role="alert"` и `reload`, 404 — «не найден», успех — данные. `aria-busy` сообщает скринридеру, что регион обновляется. Не прячьте ошибку за `v-if="!user"`: пользователь должен отличать «нет данных» от «не смогли загрузить».

### 5. Тест гарда

```ts
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vitest'
import { routes } from './routes'
import { authGuard } from './guards'

beforeEach(() => setActivePinia(createPinia()))
it('гостя с /admin отправляет на login с redirect', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes })
  router.beforeEach(authGuard)
  await router.push('/admin')
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.redirect).toBe('/admin')
})
```

## Критерии приёмки

- [ ] `/users/abc` уходит в `not-found`, `/users/42` открывает профиль.
- [ ] Гость на `/admin` получает `login` с `redirect=/admin`; гард возвращает значение, `next()` нигде не вызывается.
- [ ] Лоадер подключён до роутера: нет кадра с пустым `<h1>`, быстрая смена `id` отменяет запрос.
- [ ] Четыре состояния различимы, у ошибки «Повторить»; `title` и скролл обновляются.

## Как проверить

```bash
bunx vitest run src/router/guards.spec.ts && bunx vue-tsc --noEmit
```
Ручной прогон: DevTools → Network → throttling «Slow 3G», откройте `/users/42` — страница появляется сразу с данными, без мигания. Введите `/users/999999` — «Пользователь не найден», а не бесконечная загрузка. Отключите сеть и нажмите «Повторить» — снова ошибка с кнопкой. Выйдите из аккаунта и откройте `/admin` напрямую — редирект на `/login?redirect=/admin`.

## Вопросы

<details><summary>1. Почему `next()` в гарде больше не нужен?</summary>

С 5.0.3 он deprecated: гард возвращает `undefined` (продолжить), `false` (отменить) или объект маршрута (редирект). Возврат значения убирает класс багов, где `next()` вызывали дважды или забывали вызвать вовсе.
</details>

<details><summary>2. Чем `beforeEnter` маршрута отличается от глобального `beforeEach`?</summary>

`beforeEnter` срабатывает только при входе в этот record: переход `/users/1` → `/users/2` его не вызовет, потому что компонент переиспользуется. Глобальный `beforeEach` срабатывает на каждой навигации; для «каждый раз» внутри одного маршрута нужен `onBeforeRouteUpdate`.
</details>

<details><summary>3. Что даёт data loader против `onMounted` + fetch?</summary>

Лоадер выполняется внутри навигации, поэтому компонент рендерится с готовыми данными — нет пустого кадра и запроса «в никуда» при быстром уходе. Он получает `signal` от роутера, умеет префетч и SSR. Цена — экспериментальный статус API.
</details>

<details><summary>4. Как отменить запрос при быстрой смене `id`?</summary>

Передать `signal` из аргументов лоадера в `fetch`/axios: роутер абортит его при новой навигации. В стабильном варианте — `AbortController` в `watch(() => props.id, load, { immediate: true })` с `abort()` в `onCleanup`.
</details>

<details><summary>5. Чем 404 отличается от 500 в UI?</summary>

404 — валидный ответ: «пользователя нет», без кнопки «Повторить», часто со ссылкой назад. 500 — сбой: `role="alert"`, кнопка повтора и текст ошибки. Смешивать их в одно «Что-то пошло не так» — скрывать разницу между «нет данных» и «сервер упал».
</details>

## Связанное

- [[Router Setup & createRouter]] — конфигурация и history-режимы.
- [[Navigation Guards]] — порядок гардов и возврат значений.
- [[Data Loaders (Vue Router 4.4+)]] — `defineBasicLoader`, Colada-вариант.
- [[Route Records, Params & Query]] — params, query, `props: true`.
- [[Error Handling (onErrorCaptured & app.config)]] — ошибки вне навигации.
