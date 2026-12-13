---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Authentication & Authorization

Аутентификация отвечает «кто ты», авторизация — «что тебе можно». На клиенте нет ни того, ни другого: код в браузере можно изменить, поэтому настоящая проверка всегда на сервере, а Vue-приложение хранит состояние сессии и прячет недоступный UI.

> [!info] Актуально на декабрь 2026: Vue 3.5.47, Vue Router 5.7.1, Nuxt 4.7.1. `nuxt-auth-utils` 0.6.4, `oidc-client-ts` 3.5.0, `jose` 6.x. `next()` в гардах deprecated с Vue Router 5.0.3 — возвращай значение.

## Два разных вопроса

| | Аутентификация | Авторизация |
|---|---|---|
| Вопрос | кто пользователь | что ему разрешено |
| Где проверяется | сервер: IdP, сессия, подпись токена | сервер: роли, права, владелец ресурса |
| Что даёт клиенту | состояние «вошёл / не вошёл» | скрытие кнопок и маршрутов |

## OIDC/OAuth2 + PKCE

SPA — публичный клиент: `client_secret` в бандле считается скомпрометированным. Поэтому используется Authorization Code Flow с PKCE: клиент придумывает `code_verifier`, отправляет его SHA-256 хеш (`code_challenge`, метод `S256`), а на обмен кода на токены предъявляет сам верификатор — перехваченный `code` без него бесполезен. OAuth2 выдаёт доступ к API (`access_token`), OIDC добавляет идентичность (`id_token` с `sub`, `iss`, `aud`, `nonce`). `state` защищает колбэк от CSRF, `nonce` — от повторного использования `id_token`.

```ts
// src/auth/pkce.ts — пара без внешних зависимостей
function base64url(input: ArrayBuffer | Uint8Array): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function createPkcePair() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return { verifier, challenge: base64url(digest) }
}
```

```ts
// редирект на IdP: verifier и state живут только до колбэка
const { verifier, challenge } = await createPkcePair()
const state = base64url(crypto.getRandomValues(new Uint8Array(16)))
sessionStorage.setItem('pkce_verifier', verifier)
sessionStorage.setItem('oauth_state', state)
const params = new URLSearchParams({
  response_type: 'code', client_id: import.meta.env.VITE_OIDC_CLIENT_ID,
  redirect_uri: `${location.origin}/auth/callback`, scope: 'openid profile email',
  code_challenge: challenge, code_challenge_method: 'S256', state,
})
location.assign(`${import.meta.env.VITE_OIDC_AUTHORITY}/authorize?${params}`)
```

Готовая реализация — `oidc-client-ts` (PKCE, silent renew, storage abstraction).

## Где хранить токены

| Хранилище | XSS | CSRF | Переживает перезагрузку | Когда годится |
|---|---|---|---|---|
| Память (переменная модуля) | читается, но не крадётся надолго | нет | нет | access token в SPA |
| `localStorage` | читается и остаётся | нет | да | не годится для токенов |
| httpOnly cookie | недоступна JS | нужна защита | да | refresh token, сессия |
| BFF (Nuxt server) | токены не в браузере | cookie + SameSite | да | рекомендуемый вариант |

Правило: **access token — в памяти, refresh — в httpOnly/SameSite cookie, а лучше вообще без токенов в браузере через BFF**. `localStorage` для access-токена превращает любую XSS в захват сессии.

## Refresh и ротация

- access token живёт 5–15 минут; по 401 клиент делает один refresh и повторяет запрос; refresh ротируется, а повторное использование старого — сигнал кражи, сервер рвёт цепочку;
- параллельные 401 не должны запускать N refresh-запросов — нужен single-flight (`refreshInFlight ??= fetch(...)` с `finally(() => refreshInFlight = null)`).

## Nuxt: серверные сессии (nuxt-auth-utils 0.6)

Модуль кладёт сессию в **запечатанную** cookie (шифрование + подпись, ключ из `NUXT_SESSION_PASSWORD`, минимум 32 символа). База не нужна, но объём ограничен ~4 KB: в сессии — `id`, `user` и небольшие флаги, а не профиль и не список прав.

```ts
// server/api/login.post.ts
import { z } from 'zod'
const bodySchema = z.object({ email: z.email(), password: z.string().min(8) })

export default defineEventHandler(async (event) => {
  const { email, password } = await readValidatedBody(event, bodySchema.parse)
  const account = await verifyCredentials(email, password) // своя проверка хеша
  if (!account) throw createError({ statusCode: 401, statusMessage: 'Bad credentials' })

  await setUserSession(event, {
    user: { id: account.id, name: account.name, role: account.role },
    secure: { refreshToken: account.refreshToken }, // не отдаётся клиенту
  })
  return { ok: true }
})
```

В защищённом роуте `const { user } = await requireUserSession(event)` бросает 401, если сессии нет. На клиенте — `const { loggedIn, user, session, ready, fetch, clear } = useUserSession()`: всё реактивное, `loggedIn` и `user` это `ComputedRef`, а `ready` не даёт мигать «войдите» до загрузки сессии.

> [!warning] Не смешивай сессии
> В Nuxt 4.6+ есть серверные сессии `useSession()` из `nuxt/server` — это другая cookie (`nuxt-session`) со своим секретом, сессия из `nuxt-auth-utils` ей не читается. Выбери один механизм.

## JWT: валидация на сервере

`jwt-decode` — разбор base64, а не проверка. Сервер обязан проверить подпись по JWKS, алгоритм из allowlist (никакого `none` и `HS256` с публичным ключом), `iss`, `aud`, `exp`/`nbf` и clock skew.

```ts
// server/utils/jwt.ts
import { createRemoteJWKSet, jwtVerify } from 'jose'
const JWKS = createRemoteJWKSet(new URL('https://id.example.com/.well-known/jwks.json'))

export const verifyAccessToken = async (token: string) =>
  (await jwtVerify(token, JWKS, {
    issuer: 'https://id.example.com/',
    audience: 'api',
    algorithms: ['RS256'],
    clockTolerance: 60,
  })).payload
```

## RBAC и ABAC

**RBAC** — роль → набор прав: просто, пока ролей мало. **ABAC** — решение по атрибутам (владелец, tenant, статус): гибче, но политику нужно тестировать. Роли в токене устаревают: понижение не должно ждать истечения JWT, поэтому права либо считаются на сервере по `sub`, либо токен короткоживущий.

```ts
// shared/policies/post.ts — один модуль для клиента и сервера
type Action = 'post:read' | 'post:update' | 'post:delete'
type User = { id: string; role: 'admin' | 'editor' | 'viewer' }

export function can(user: User, action: Action, post?: { authorId: string }): boolean {
  if (user.role === 'admin') return true
  if (action === 'post:read') return true
  return user.role === 'editor' && post?.authorId === user.id
}
```

Клиент вызывает `can()` только чтобы скрыть кнопку; сервер — перед изменением.

## Гарды роутера — только UX

Гард не защищает данные: API можно вызвать напрямую, отключить JS или подменить стор. Его задачи — не показать заведомо недоступную страницу и сохранить `redirect`.

```ts
// router/index.ts — типы meta объявляются через declare module 'vue-router'
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.ready) await auth.bootstrap() // один запрос /me на всё приложение
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.meta.roles && !to.meta.roles.some((role) => auth.roles.includes(role))) {
    return { name: 'forbidden' }
  }
})
```

Возврат локации вместо `next()` — стиль Vue Router 5; смешивать оба стиля в одном гарде нельзя.

## CSRF при cookie-auth

Если сессия в cookie, браузер приложит её к запросу с чужого сайта. Защита слоями:

1. `SameSite=Lax` (дефолт браузеров) — cookie не уйдёт с cross-site POST; `Strict` строже, но ломает возврат по внешней ссылке; `None` требует `Secure` и открывает CSRF.
2. Проверка `Origin`/`Referer` на мутирующих запросах.
3. CSRF-токен (double submit): значение в cookie + заголовок `X-CSRF-Token`, сервер сравнивает.
4. Никаких мутаций по `GET` — префетч и `<img src>` не должны ничего менять.

```ts
// server/middleware/csrf.ts — минимальная проверка Origin
export default defineEventHandler((event) => {
  const origin = getHeader(event, 'origin')
  if (!['GET', 'HEAD'].includes(getMethod(event)) && origin && new URL(origin).host !== getRequestHost(event)) {
    throw createError({ statusCode: 403, statusMessage: 'Bad origin' })
  }
})
```

Для Nuxt есть модуль `nuxt-csurf` 1.6.6: выдаёт токен, проверяет заголовок, умеет исключения для вебхуков.

Схема: полный цикл входа через BFF — токены остаются на сервере, браузер получает только httpOnly-cookie.

```mermaid
sequenceDiagram
  participant B as Браузер
  participant A as Nuxt BFF
  participant I as IdP
  participant P as API
  B->>A: GET /auth/login
  A->>I: redirect authorize с S256 challenge
  I-->>B: форма входа
  B->>I: логин и пароль
  I-->>A: code на /auth/callback
  A->>I: POST token с code_verifier
  I-->>A: id_token и refresh_token
  A->>A: setUserSession, запечатанная cookie
  A-->>B: Set-Cookie httpOnly, SameSite=Lax
  B->>A: GET /api/orders с cookie
  A->>P: Bearer access_token
  P-->>A: данные
  A-->>B: JSON без токенов
```

## Практика

**Упражнение.** Single-flight refresh и аудит хранения токенов — 30–40 минут.

- Шаги:
  1. Провести аудит: `grep -rn "localStorage" src`; access token перенести в переменную модуля, refresh — в httpOnly cookie (или за BFF).
  2. Реализовать single-flight: `refreshInFlight ??= fetch('/auth/refresh')` с `finally(() => { refreshInFlight = null })`.
  3. Написать тест: три параллельных ответа `401` дают ровно один запрос на `/auth/refresh`, после чего исходные запросы повторяются.
  4. В гарде `beforeEach` вернуть `{ name: 'login', query: { redirect: to.fullPath } }` и проверить тестом, что после входа пользователь попадает на исходный путь.
- Критерий готовности:
  - [ ] Счётчик мока: три `401` → один refresh.
  - [ ] В `localStorage` нет токенов (тест или grep в CI).
  - [ ] Гард возвращает локацию, `next()` нигде не вызывается.

**Вопросы для самопроверки.**

1. **Базовый.** Почему access token держат в памяти, а refresh — в httpOnly cookie?
   <details><summary>Ответ</summary>

   Access token живёт минуты, и его кража из `localStorage` даёт долгий доступ; в памяти он исчезает с перезагрузкой страницы. Refresh живёт долго, поэтому его прячут от JS в httpOnly cookie — XSS не может его прочитать, а браузер прикладывает cookie сам.
   </details>

2. **Средний.** Зачем PKCE, если SPA — публичный клиент без секрета?
   <details><summary>Ответ</summary>

   Секрета у SPA нет, поэтому перехваченный `code` нельзя защитить `client_secret`. PKCE привязывает код к `code_verifier`, который остаётся у клиента: на обмене предъявляется сам верификатор, и украденный код без него бесполезен. Это защита от перехвата редиректа и подмены приложения.
   </details>

3. **Сложный.** Почему роли в JWT устаревают и как не ждать истечения токена при понижении?
   <details><summary>Ответ</summary>

   Токен — снимок прав на момент выдачи: понижение роли в системе не меняет уже подписанный JWT. Поэтому либо токен делают короткоживущим и права пересчитывают на сервере по `sub`, либо проверяют актуальные права на каждом запросе к API, а роли в токене используют только для UX.
   </details>

## Связанное

- [[Navigation Guards]] — синтаксис гардов и возврат локаций в Vue Router 5.
- [[Nuxt Server (Nitro) & Modules]] — серверные роуты, middleware и сессии.
- [[Security: XSS, CSRF & CSP]] — почему XSS обесценивает любую схему хранения токенов.
- [[Pinia]] — состояние сессии и серверная истина.
