---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Programmatic Navigation

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1. `push()`/`replace()` возвращают Promise; `back()`, `forward()`, `go()` — `void`.

Навигация бывает декларативной (`<RouterLink>`) и программной (`router.push()` и компания). Программная нужна там, где переход — следствие действия: сабмит формы, ответ API, истёкшая сессия, кнопка «назад» в мастере.

Схема: выбор между push, replace и go и что возвращает Promise навигации при успехе и провале.

```mermaid
flowchart TD
    A["действие: сабмит, ответ API, истёкшая сессия"] --> Q1{"нужна новая запись в истории?"}
    Q1 -->|"да"| PUSH["router.push(location)"]
    Q1 -->|"нет"| REP["router.replace(location)"]
    HIST["кнопки назад и вперёд"] --> GO["router.go(n), back(), forward()"]
    PUSH --> Q2{"навигация подтверждена?"}
    REP --> Q2
    Q2 -->|"да"| OK["Promise резолвится с undefined"]
    Q2 -->|"нет"| FAIL["NavigationFailure: aborted, cancelled, duplicated"]
    RES["router.resolve(location)"] --> HREF["href и fullPath без перехода"]
```

## push / replace / go

| Декларативно | Программно | Что делает |
|---|---|---|
| `<RouterLink to="...">` | `router.push(...)` | новый элемент истории |
| `<RouterLink to="..." replace>` | `router.replace(...)` | заменяет текущий элемент |
| — | `router.go(n)` | шаг по истории, как `window.history.go(n)` |
| — | `router.back()` | `go(-1)` |
| — | `router.forward()` | `go(1)` |

```ts
import { useRouter } from 'vue-router'

const router = useRouter()

router.push('/users/42')                                   // новый адрес
router.replace({ name: 'login' })                          // без новой записи в истории
router.go(-2)                                              // на две страницы назад
router.back()                                              // к предыдущей
router.forward()                                           // вперёд по истории
```

`go()` вне диапазона истории падает молча — проверять результат бессмысленно. Все три метода работают одинаково при любой `history` (web, hash, memory), поэтому в SSR `history.go` просто ничего не сделает.

## Строка или объект

```ts
// строка: путь отдаётся как есть (уже закодированным)
router.push('/users/eduardo%20san%20martin')

// объект с path: params игнорируются, кодировать нужно самому
router.push({ path: '/users/42', query: { tab: 'posts' } })

// объект с name: params подставляются и кодируются роутером
router.push({ name: 'user', params: { id: 42, tab: 'posts' } }) // лишние params отброшены
router.push({ name: 'user', params: { id: 42 }, query: { tab: 'posts' }, hash: '#activity' })
```

Правила, о которые спотыкаются чаще всего:

- `params` живут **только** вместе с `name`. С `path` они молча теряются.
- `query` и `hash` работают с любым вариантом.
- Repeatable-параметр (`/:slugs+`) принимает только массив; `null` или `[]` убирают его; для необязательного `:id?` убрать параметр = передать `null`.
- Строку из пользовательских данных собирать руками опасно: `/` внутри значения сломает сегментацию. `name` + `params` кодирует каждый сегмент, включая `/` → `%2F`.

## Явный resolve

Если нужен адрес без перехода (для `href`, аналитики, `window.open`):

```ts
const location = router.resolve({ name: 'user', params: { id: 42 } })
location.href     // '/users/42'
location.fullPath // '/users/42?tab=posts#activity'
location.matched  // массив совпавших route records
```

`resolve()` не запускает гарды — только строит локацию. Для `router-link`-подобного поведения с абсолютным URL используйте `new URL(href, location.origin)`.

## Promise и провалы навигации

```ts
const failure = await router.push('/articles/2')

if (!failure) {
  // навигация состоялась (в том числе через редирект)
} else {
  // пользователь остался на месте
}
```

Возвращаемое значение: `undefined` при успехе или объект `NavigationFailure` (это `Error` с полями `to`, `from`, `type`).

| Тип | Причина |
|---|---|
| `NavigationFailureType.aborted` | гард вернул `false` |
| `NavigationFailureType.cancelled` | началась новая навигация, пока шла текущая |
| `NavigationFailureType.duplicated` | мы уже на этом адресе |

```ts
import { isNavigationFailure, NavigationFailureType } from 'vue-router'

const failure = await router.push({ name: 'article', params: { id: 2 } })

if (isNavigationFailure(failure, NavigationFailureType.aborted)) {
  toast('Есть несохранённые изменения — уйти всё равно?')
}

if (isNavigationFailure(failure, NavigationFailureType.duplicated)) {
  // безобидный случай: клик по ссылке на текущую страницу
}

// без второго аргумента — проверка «это вообще провал навигации?»
if (isNavigationFailure(failure)) { /* ... */ }
```

> [!warning] `duplicated` приходит **не всегда**: если адрес и параметры совпадают полностью, второй `push` может и не создать навигацию. Получать `duplicated` стоит только там, где действительно нужно отличить «повторный клик».

Глобально провалы ловятся в `afterEach` третьим аргументом:

```ts
router.afterEach((to, from, failure) => {
  if (failure) trackNavigationAbort(to, from, failure.type)
})
```

Редирект — **не** провал: он создаёт новую навигацию. Признак — `redirectedFrom` у текущего маршрута:

```ts
await router.push('/account')
if (router.currentRoute.value.redirectedFrom) {
  // пользователя перекинуло, например, на /login
}
```

## Пример: редирект после логина

Классика: пользователь ткнул в защищённую страницу, попал на логин, после входа должен вернуться туда, куда шёл.

```ts
// src/router/guards.ts
import { router } from '@/router'
import { useAuthStore } from '@/stores/auth'

router.beforeEach(to => {
  const auth = useAuthStore()
  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
})
```

```ts
// src/pages/LoginPage.vue
<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const email = ref('')
const password = ref('')
const error = ref<string | null>(null)

async function submit() {
  error.value = null
  try {
    await auth.login(email.value, password.value)
  } catch {
    error.value = 'Неверный email или пароль'
    return
  }

  // куда вернуться: из query, иначе на главную
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'

  // replace, чтобы «назад» не возвращал на форму логина
  await router.replace(redirect)
}
</script>

<template>
  <form @submit.prevent="submit">
    <input v-model="email" type="email" autocomplete="username" />
    <input v-model="password" type="password" autocomplete="current-password" />
    <p v-if="error">{{ error }}</p>
    <button :disabled="auth.pending">Войти</button>
  </form>
</template>
```

Почему `replace`, а не `push`: иначе в истории остаётся `/login`, и кнопка «назад» после входа возвращает на форму, что пользователь воспринимает как разлогин.

Проверка безопасности: `redirect` из query — это пользовательский ввод. Прежде чем переходить, убедитесь, что адрес внутренний (`redirect.startsWith('/')` и не начинается с `//`), иначе получите open redirect.

```ts
function safeRedirect(raw: unknown): string {
  const value = typeof raw === 'string' ? raw : '/'
  return value.startsWith('/') && !value.startsWith('//') ? value : '/'
}
```

> [!tip] Если после `await router.replace(...)` код продолжает выполняться (закрыть меню, спрятать оверлей), помните: Promise резолвится и при провале. Проверяйте `isNavigationFailure`, если от этого зависит UI.

## Связанное

- [[Navigation Guards]]
- [[Route Records, Params & Query]]
- [[Nested & Dynamic Routes]]
- [[Authentication & Authorization]]
- [[Vue Router 5]]
