---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Security: XSS, CSRF & CSP

Фронтенд — граница, где встречаются недоверенные данные и привилегированный контекст пользователя. Vue закрывает часть векторов по умолчанию (экранирование в шаблонах), но `v-html`, ссылки, стили и сессии остаются на разработчике.

> [!info] Актуально на декабрь 2026: Vue 3.5.47, Vite 8.4.2, `dompurify` 3.5.1. Правила безопасности от версии не зависят, но nonce для CSP у Vite задаётся через `html.cspNonce`.

## `{{ }}` против `v-html`

Vue экранирует интерполяцию через `textContent`, а динамические атрибуты — через `setAttribute`. Поэтому `<h1>{{ userText }}</h1>` безопасен даже с `<script>alert(1)</script>` внутри: в DOM попадёт текст, а не разметка.

```vue
<!-- ✅ экранируется автоматически -->
<p>{{ comment.body }}</p>
<!-- ❌ исполняется как HTML -->
<div v-html="comment.body" />
```

`v-html` ставит `innerHTML` и исполняет всё, что там окажется: `<img onerror>`, `<svg onload>`, `<iframe srcdoc>`. Пользовательский HTML без санитайзера не вставляется никогда; для запрета на уровне линтера — правило `vue/no-v-html` из `eslint-plugin-vue` (входит в `flat/recommended`).

## Санитайзер: DOMPurify

Если rich-text всё-таки нужен (комментарии, письма, CMS), санитайзер обязателен — на сервере при сохранении и на клиенте при рендере.

```ts
// src/lib/sanitize.ts
import DOMPurify from 'dompurify'

// Разрешён минимальный набор тегов; ссылки — только безопасных схем
const CONFIG = {
  ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'code', 'blockquote'],
  ALLOWED_ATTR: ['href', 'title', 'rel', 'target'],
  ALLOW_DATA_ATTR: false,
}

export function sanitizeHtml(dirty: string): string {
  const clean = DOMPurify.sanitize(dirty, CONFIG)
  // внешние ссылки не должны получать доступ к window.opener
  return clean.replace(/<a /g, '<a rel="noopener noreferrer nofollow" ')
}
```

> [!danger] Санитайзер не делает HTML безопасным по смыслу
> Он убирает исполняемые векторы, но не запрещает фишинг, трекинг-пиксели и подмену текста. Контент от пользователя лучше показывать как текст.

## URL и стили

- **URL-инъекция**: `<a :href="userUrl">` с `javascript:alert(1)` исполняет код по клику. Санитизировать URL нужно **на сервере до сохранения** (`@braintree/sanitize-url`), а на клиенте — проверять схему.
- **CSS-инъекция**: `:style="userStyles"` позволяет наложить прозрачный блок поверх кнопки «Войти» (clickjacking). Разрешай конкретные свойства и значения, а не произвольный объект.

```ts
export function safeHref(raw: string): string {
  try {
    const url = new URL(raw, window.location.origin)
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : '#'
  } catch {
    return '#'
  }
}
```

## CSP: Content Security Policy

CSP — единственный механизм, который ограничивает последствия XSS, даже если санитайзер что-то пропустил. Начинать надо с `report-only`, собирать отчёты, потом включать блокировку.

```text
Content-Security-Policy:
  default-src 'self'; script-src 'self' 'nonce-{RANDOM}' 'strict-dynamic';
  style-src 'self' 'nonce-{RANDOM}'; img-src 'self' data: blob:;
  connect-src 'self' https://api.example.com;
  object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

Ключевой вопрос для Vue: нужен ли `unsafe-eval`. Шаблоны в SFC компилируются на этапе сборки в render-функции — `eval`/`new Function` в рантайме не нужны. А runtime-компилятор (шаблон строкой в `template`, in-DOM шаблоны, `vue/dist/vue.esm-bundler.js`) вызывает `new Function`, и без `unsafe-eval` приложение упадёт: такие шаблоны надо переписать в SFC, а не ослаблять политику.

Для inline-скриптов и стилей используется nonce: Vite подставляет его через `html.cspNonce`, но заглушку обязательно менять на уникальное значение для каждого запроса.

```ts
// vite.config.ts — заглушка заменяется на сервере при отдаче index.html
export default defineConfig({ html: { cspNonce: '__CSP_NONCE__' } })
```

> [!warning] Чего CSP не закрывает
> `style-src 'unsafe-inline'` часто оставляют ради сторонних библиотек — это разрешает inline-стили, но не скрипты. `data:` в `script-src` запрещён всегда. `frame-ancestors` не работает в `<meta>`, только в HTTP-заголовке.

## Trusted Types

Trusted Types — режим, в котором `innerHTML`, `eval`, `script.src` принимают не строки, а `TrustedHTML`/`TrustedScript` из зарегистрированной политики.

```text
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types app default
```

Vue не имеет встроенной поддержки Trusted Types: `v-html` присваивает строку в `innerHTML` и при включённом режиме бросит `TypeError`. Варианты — зарегистрировать default-политику, которая санитайзит всё, либо не использовать `v-html` вовсе.

```ts
window.trustedTypes?.createPolicy('default', {
  createHTML: (dirty: string) => DOMPurify.sanitize(dirty),
})
```

После этого `DOMPurify.sanitize(dirty, { RETURN_TRUSTED_TYPE: true })` возвращает `TrustedHTML`, который можно присвоить в `innerHTML`.

## CSRF

CSRF возможен там, где браузер сам прикладывает cookie к запросу. Если токен в `localStorage` и передаётся заголовком — CSRF нет, но XSS становится фатальным. Если сессия в cookie — нужна защита.

| Механизм | Что даёт | Ограничения |
|---|---|---|
| `SameSite=Lax` | cookie не уходит с cross-site POST | дефолт браузеров, но не замена токену |
| `SameSite=Strict` | строже, ломает переходы по ссылкам | плохой UX для внешних ссылок |
| CSRF-токен (double submit) | заголовок и cookie должны совпасть | нужен эндпоинт выдачи |

## Prototype pollution

Загрязнение прототипа — запись в `Object.prototype` через ключи `__proto__`, `constructor`, `prototype`. Приходит из query-параметров, JSON от API, «умного» deep merge и библиотек парсинга.

```ts
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype'])
export function safeMerge(target: Record<string, unknown>, source: Record<string, unknown>) {
  for (const key of Object.keys(source)) {
    const value = source[key]
    if (FORBIDDEN.has(key)) continue
    if (!value || typeof value !== 'object' || Array.isArray(value)) target[key] = value
    else safeMerge((target[key] ??= {}) as Record<string, unknown>, value as Record<string, unknown>)
  }
  return target
}
```

`JSON.parse` с `reviver`, отбрасывающим `__proto__`, и `Object.create(null)` для словарей из пользовательских ключей закрывают остальные пути. Vue-реактивность не защищает: `reactive(obj)` с загрязнённым объектом просто сделает загрязнение реактивным.

## Секреты во фронтенде

Всё, что попало в бандл, доступно пользователю. `import.meta.env.VITE_*` подставляется на этапе сборки как строка — это не «переменная окружения», а литерал в JS. В Nuxt `runtimeConfig.public` уходит в HTML, приватная часть `runtimeConfig` доступна только серверу.

- API-ключи, пароли, JWT-секреты и строки подключения — только на сервере; «публичный» ключ (Stripe publishable, Mapbox) ограничивай по домену и квотам;
- source maps в продакшене — скрытые или в Sentry, а не публично; `.env` в `.gitignore`, значения — в секрет-менеджере CI.

## Зависимости и цепочка поставок

- `npm audit` / `pnpm audit` в CI — не единственный источник, база advisory отстаёт; в деплое — `npm ci` с закоммиченным lock-файлом;
- `osv-scanner` / `socket.dev` — известные уязвимости и подозрительные postinstall-скрипты;
- SRI (`integrity="sha384-..."`, `crossorigin="anonymous"`) для сторонних скриптов с CDN.

## Пример: безопасный HTML-контент

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { sanitizeHtml } from '@/lib/sanitize'

const props = defineProps<{ html: string }>()
const safe = computed(() => sanitizeHtml(props.html)) // кэш на изменение входа
</script>

<template>
  <!-- единственное место, где v-html разрешён -->
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div class="prose" v-html="safe" />
</template>
```

## Схема угроз

Схема: источники недоверенных данных, векторы и защитные механизмы, которые их закрывают.

```mermaid
flowchart TD
  U["Недоверенные данные: URL, API, CMS"] --> H["v-html и innerHTML"]
  U --> A["href с javascript:"]
  U --> S[":style и clickjacking"]
  U --> M["deep merge и __proto__"]
  H --> X["XSS: кража сессии и действий"]
  A --> X
  X --> CSP["CSP и Trusted Types"]
  X --> SAN["DOMPurify"]
  S --> SAN
  M --> P["Prototype pollution"]
  P --> G["Фильтр ключей и Object.create(null)"]
```

## Чек-лист перед релизом

| Проверка | Как |
|---|---|
| `v-html` только с санитайзером | `vue/no-v-html` + ревью |
| CSP включён, `unsafe-eval` отсутствует | заголовок + отчёт в report-only |
| Cookie сессии `httpOnly`, `Secure`, `SameSite` | DevTools → Application → Cookies |
| CSRF-защита на мутирующих запросах | токен или `Origin`-проверка |
| Нет секретов в бандле | `grep -r "VITE_" dist` и ревью env |
| Зависимости без критичных advisory | `npm audit --omit=dev` + `osv-scanner` |

## Практика

**Упражнение.** XSS-аудит компонента с rich-text — 30–40 минут.

- Шаги:
  1. Включить `vue/no-v-html` и найти все точки вставки HTML: `grep -rn "v-html" src`.
  2. Прогнать три payload'а — `<img src=x onerror=alert(1)>`, `<a href="javascript:alert(1)">x</a>`, `<svg onload=alert(1)>` — через компонент до и после DOMPurify.
  3. Добавить `safeHref` и тест: `javascript:` превращается в `#`, `https:` сохраняется.
  4. Включить CSP в `report-only` с nonce и `strict-dynamic`, собрать отчёты и проверить, что `unsafe-eval` не требуется.
- Критерий готовности:
  - [ ] Тест подтверждает: `onerror` и `javascript:` не выживают санитайз.
  - [ ] В консоли нет CSP-отчётов об `unsafe-eval`; `v-html` остался в одном месте.
  - [ ] Внешние ссылки после санитайза несут `rel="noopener noreferrer"`.

**Вопросы для самопроверки.**

1. **Базовый.** Почему `{{ }}` безопасен, а `v-html` — нет?
   <details><summary>Ответ</summary>

   Интерполяция пишется через `textContent`: браузер получает текст и не разбирает его как разметку. `v-html` присваивает строку в `innerHTML`, и всё, что похоже на тег или обработчик (`<img onerror>`, `<svg onload>`), исполняется в контексте страницы.
   </details>

2. **Средний.** Почему для SFC `unsafe-eval` не нужен, а для шаблона строкой — нужен?
   <details><summary>Ответ</summary>

   Шаблон SFC компилируется на этапе сборки в render-функцию, в рантайме `eval`/`new Function` не вызываются. Runtime-компилятор (шаблон в `template`, in-DOM шаблоны, `vue.esm-bundler.js`) собирает функцию из строки через `new Function`, и без `unsafe-eval` приложение падает — такие шаблоны переписывают в SFC, а политику не ослабляют.
   </details>

3. **Сложный.** Зачем Trusted Types, если уже есть DOMPurify и CSP?
   <details><summary>Ответ</summary>

   CSP ограничивает источники и inline-скрипты, но не мешает присвоить строку в `innerHTML`, если санитайзер где-то забыли. Trusted Types делает сам `innerHTML` типизированным: строка туда не проходит, нужен `TrustedHTML` из зарегистрированной политики. Это защищает от новых мест вставки, которые появились после аудита.
   </details>

## Связанное

- [[Authentication & Authorization]] — где хранить токены и почему XSS отменяет любую схему.
- [[Template Syntax & Data Binding]] — как Vue экранирует интерполяцию и атрибуты.
- [[VNodes & Template Compilation]] — почему SFC-шаблоны не требуют runtime-компилятора.
- [[Forms & Validation (VeeValidate, FormKit, Zod)]] — серверная валидация как часть периметра.
