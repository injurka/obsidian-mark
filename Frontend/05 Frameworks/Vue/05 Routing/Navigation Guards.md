---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Navigation Guards

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1. С 5.0.3 вызов `next()` в гардах помечен deprecated — актуальный стиль: вернуть значение из гарда.

Гарды — точки перехвата навигации: глобальные, на конкретном маршруте и внутри компонента. Ими делают авторизацию, «не уходи с несохранёнными изменениями», дозагрузку данных и аналитику.

Схема: порядок гардов на одной навигации — от `beforeRouteLeave` до `afterEach` и обновления DOM.

```mermaid
sequenceDiagram
  participant U as Пользователь
  participant R as Роутер
  participant O as Старый компонент
  participant G as Глобальные гарды
  participant N as Новый компонент
  U->>R: router.push('/checkout')
  R->>O: beforeRouteLeave
  O-->>R: true или false
  R->>G: beforeEach
  G-->>R: return-значение
  R->>R: beforeRouteUpdate для переиспользуемых
  R->>R: beforeEnter совпавших record
  R->>R: резолв асинхронных компонентов
  R->>N: beforeRouteEnter
  R->>G: beforeResolve
  G-->>R: последняя точка отмены
  R->>R: подтверждение навигации
  R->>G: afterEach
  R->>N: обновление DOM
```

## Виды гардов

| Гард | Уровень | Может отменить/редиректить | Есть `this` |
|---|---|---|---|
| `router.beforeEach` | глобальный | да | нет |
| `router.beforeResolve` | глобальный | да | нет |
| `router.afterEach` | глобальный | нет (только побочные эффекты) | нет |
| `beforeEnter` | route record | да | нет |
| `beforeRouteEnter` | компонент (Options API) | да | нет (компонент не создан) |
| `beforeRouteUpdate` | компонент | да | да |
| `beforeRouteLeave` | компонент | да | да |
| `onBeforeRouteUpdate` / `onBeforeRouteLeave` | компонент (Composition API) | да | — |

`beforeRouteEnter` не имеет Composition-аналога: до создания компонента `setup()` не выполняется. В `<script setup>` его роль берут `beforeEach`/`beforeResolve` или data loaders.

## beforeEnter на маршруте

```ts
const routes: RouteRecordRaw[] = [
  {
    path: '/users/:id',
    component: UserDetails,
    // срабатывает ТОЛЬКО при входе с другого маршрута,
    // не при смене /users/2 → /users/3 и не при смене query/hash
    beforeEnter: (to, from) => {
      if (!canView(to.params.id)) return false
    },
  },
  {
    path: '/checkout',
    component: Checkout,
    // массив: гарды выполняются по порядку, можно переиспользовать
    beforeEnter: [requireAuth, requireCart],
  },
]
```

`beforeEnter` у родителя не вызывается при переходах между его детьми (`/user/list` → `/user/details`) — только на входе в родительский сегмент. Для «каждый раз» нужен глобальный гард или `beforeRouteUpdate`.

## In-component гарды

```vue
<script setup lang="ts">
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

onBeforeRouteUpdate((to, from) => {
  // компонент переиспользуется: /users/1 → /users/2
  if (isDirty.value) return false
})

onBeforeRouteLeave(() => {
  if (!isDirty.value) return
  const ok = window.confirm('Есть несохранённые изменения. Уйти?')
  if (!ok) return false
})
</script>
```

Options API эквивалент (`beforeRouteEnter` / `beforeRouteUpdate` / `beforeRouteLeave`) живёт в том же файле, но не работает при `__VUE_OPTIONS_API__: false`. В новом коде его не используют.

## Порядок выполнения

1. навигация запущена;
2. `beforeRouteLeave` в деактивируемых компонентах;
3. глобальный `beforeEach`;
4. `beforeRouteUpdate` в переиспользуемых компонентах;
5. `beforeEnter` у совпавших record'ов;
6. резолв асинхронных компонентов (загрузка чанков);
7. `beforeRouteEnter` в активируемых компонентах;
8. глобальный `beforeResolve`;
9. навигация подтверждена;
10. глобальный `afterEach`;
11. обновление DOM;
12. колбэки `next(vm => ...)` из `beforeRouteEnter`.

Практические следствия: `beforeEach` срабатывает **до** загрузки чанка — там нельзя рассчитывать на наличие компонента; `beforeResolve` — последняя точка, где навигацию ещё можно отменить, и единственная, где компонент уже загружен.

## Return-стиль вместо next()

```ts
// ❌ старый стиль: next() deprecated с 5.0.3
router.beforeEach((to, from, next) => {
  if (to.meta.requiresAuth && !isLoggedIn()) next({ name: 'login' })
  next()
})

// ✅ return-стиль
router.beforeEach((to, from) => {
  if (to.meta.requiresAuth && !isLoggedIn()) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  // ничего не вернули (или вернули true) — навигация продолжается
})
```

Что возвращать:

| Возврат | Результат |
|---|---|
| `undefined` / `true` | продолжить навигацию |
| `false` | отменить; URL откатится к `from` |
| строка `'/login'` или объект локации | редирект (создаётся новая навигация, `from` сохраняется) |
| `throw new Error(...)` | отмена + вызов `router.onError()` |

Маппинг при миграции: `next()` → `return`, `next(false)` → `return false`, `next('/login')` → `return '/login'`.

> [!warning] Если гард объявляет третий параметр `next`, роутер **ждёт его вызова**: не вызвали — навигация повиснет, даже если вернули значение. Убирайте параметр из сигнатуры вместе со всеми `next()`.

## Асинхронность

```ts
router.beforeResolve(async to => {
  if (to.meta.requiresCamera) {
    try {
      await askForCameraPermission()
    } catch (error) {
      if (error instanceof NotAllowedError) return false // отмена
      throw error // уйдёт в router.onError
    }
  }
})
```

Пока гард не завершился, навигация «в полёте». Если за это время пользователь кликнул по другой ссылке, предыдущая навигация получит `NavigationFailure` типа `cancelled` — это норма, а не ошибка.

`inject()` внутри гардов доступен с Vue 3.3, поэтому `useAuthStore()` вызывается прямо в `beforeEach`. Внутри `async`-гарда inject нужно вызывать **до** первого `await`.

## Пример: auth + прогресс-бар

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

// 1. Старт навигации — показываем индикатор
router.beforeEach(async to => {
  const auth = useAuthStore()
  const ui = useUiStore()

  ui.startProgress()

  // сессию поднимаем один раз на старте приложения
  if (!auth.ready) await auth.fetchMe()

  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (to.meta.requiresRole && !auth.hasRole(to.meta.requiresRole as string)) {
    return { name: 'forbidden' }
  }
})

// 2. Конец навигации — гасим индикатор (в том числе при провале)
router.afterEach(() => {
  useUiStore().stopProgress()
})

// 3. Ошибка в гарде или при загрузке чанка — тоже гасим
router.onError(error => {
  useUiStore().stopProgress()
  console.error('[router]', error)
})
```

```vue
<!-- AppProgress.vue -->
<script setup lang="ts">
import { useUiStore } from '@/stores/ui'
const ui = useUiStore()
</script>

<template>
  <div class="progress" :class="{ 'progress--active': ui.pending }" />
</template>
```

> [!tip] Если полоска «залипает», почти всегда виноват гард, который не вернул значение и не вызвал `next()` (старый стиль). Второй по частоте случай — `afterEach` подписан **до** `app.use(router)` и не видит начальную навигацию: регистрируйте гарды в модуле роутера, до монтирования.

## Практика

**Упражнение.** Защити раздел `/checkout` гардом с редиректом на логин и не дай уйти со страницы с несохранёнными изменениями. — 30–40 минут.

**Шаги:**
1. Добавь маршруту `meta: { requiresAuth: true }` и глобальный `beforeEach` в return-стиле: без сессии верни `{ name: 'login', query: { redirect: to.fullPath } }`.
2. Поднимай сессию один раз (`if (!auth.ready) await auth.fetchMe()`), не дублируя запрос на каждой навигации.
3. На странице редактирования добавь `onBeforeRouteLeave`, который при `isDirty` спрашивает подтверждение и возвращает `false` при отказе.
4. Запускай прогресс-бар в `beforeEach`, гаси его в `afterEach` и `router.onError`; проверь отмену навигации и ошибку ленивого чанка.
5. Убедись, что в гардах нет третьего параметра `next`, и пройди сценарий «логин → redirect → возврат на checkout».

**Критерий готовности:**
- Прямой заход на `/checkout` редиректит на логин с `redirect`, а после входа возвращает на checkout.
- Прогресс-бар гаснет и при отмене, и при ошибке загрузки чанка.
- Уход со страницы с `isDirty` блокируется при отказе в подтверждении.

**Вопросы для самопроверки.**
1. **Базовый.** В каком порядке выполняются `beforeEach`, `beforeEnter` и `afterEach`?
   <details><summary>Ответ</summary>Сначала глобальный `beforeEach`, затем `beforeEnter` совпавшего record, после подтверждения навигации — `afterEach`. В `afterEach` навигацию уже нельзя отменить.</details>
2. **Средний.** Какие значения может вернуть гард и что они делают?
   <details><summary>Ответ</summary>`undefined` или `true` — продолжить, `false` — отменить с откатом URL, строка или объект локации — редирект, `throw` — отмена с вызовом `router.onError`.</details>
3. **Продвинутый.** Почему гард с `next` в сигнатуре зависает, даже если вернул значение?
   <details><summary>Ответ</summary>Наличие третьего параметра переключает роутер в старый режим, где он ждёт вызова `next()`. Возврат значения при этом игнорируется, поэтому параметр нужно убрать вместе со всеми вызовами `next()`.</details>

## Связанное

- [[Programmatic Navigation]]
- [[Route Meta Fields & Scroll Behavior]]
- [[Lazy Loading Routes]]
- [[Authentication & Authorization]]
- [[Vue Router 5]]
