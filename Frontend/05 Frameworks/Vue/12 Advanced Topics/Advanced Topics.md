---
type: hub
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Advanced
---

# Advanced Topics: обзор продвинутых тем Vue

Раздел для тем, которые выходят за пределы «компонент + роутер + стор», но без которых не собрать production-приложение: доступность, интернационализация, авторизация, формы, безопасность, PWA, воркеры, Web Components и кастомные рендереры.

Схема: выбор темы по задаче — быстрый маршрут к нужной заметке.

```mermaid
flowchart TD
  Q["Задача"] --> UX["Продукт и UX"]
  Q --> INT["Интеграция"]
  Q --> INF["Инфраструктура"]
  UX --> A1["a11y"]
  UX --> A2["vue-i18n"]
  UX --> A3["Auth"]
  UX --> A4["Формы"]
  INT --> A6["WebSocket / SSE"]
  INT --> A7["Web Components"]
  INT --> A8["createRenderer"]
  INF --> A5["PWA"]
```

> [!info] Актуально на декабрь 2026
> Базовая версия — Vue 3.5.47. Vapor Mode и RSC — экспериментальные/RC, отмечены отдельно. Версии библиотек — в [[История версий (Vue)]].

## Карта раздела

[[MOC 12 Advanced Topics]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

| Тема | Заметка | Ключевые инструменты |
|---|---|---|
| Доступность | [[Accessibility (a11y) & vue-a11y]] | `eslint-plugin-vuejs-accessibility`, `@vue-a11y/*`, axe-core |
| Интернационализация | [[Internationalization (vue-i18n)]] | `vue-i18n` 11.x (12 — alpha), `@nuxtjs/i18n` 10.x |
| Авторизация | [[Authentication & Authorization]] | OIDC/OAuth2, `nuxt-auth-utils`, JWT + httpOnly cookie, Pinia |
| Формы и валидация | [[Forms & Validation (VeeValidate, FormKit, Zod)]] | VeeValidate 4, FormKit 2, Zod 4 |
| Безопасность | [[Security: XSS, CSRF & CSP]] | Trusted Types, CSP, санитайзеры, `v-html` |
| PWA и офлайн | [[Service Workers & PWA (Vite PWA)]] | `vite-plugin-pwa` 2.x, Workbox |
| Фоновые задачи | [[Web Workers & Comlink]] | Comlink, `?worker`, `postMessage` |
| Реальное время | [[WebSockets, Socket.IO & SSE]] | нативный WebSocket, Socket.IO, SSE |
| Web Components | [[Web Components & defineCustomElement]] | `defineCustomElement`, Shadow DOM, `useHost` |
| Нестандартные рендереры | [[Custom Renderers & createRenderer]] | `createRenderer`, Canvas/WebGL/терминал |

## Что важно понять про каждую тему

### Доступность (a11y)

Vue не делает приложение доступным автоматически: `<div @click>` остаётся недоступным, пока не добавить роль, `tabindex` и обработку клавиатуры. Практический минимум: семантические теги, `aria-*` только когда семантики нет, фокус-менеджмент в модалках и `Teleport`, `prefers-reduced-motion` в анимациях. Автоматика — `eslint-plugin-vuejs-accessibility` в CI плюс axe в компонентных тестах.

### Интернационализация

`vue-i18n` — стандарт: `useI18n()`, ленивая загрузка словарей, плюрализация через `Intl.PluralRules`, форматирование чисел/дат через `Intl.*`. В Nuxt — `@nuxtjs/i18n` с файловым роутингом по локалям и SEO-хуками. Ключевая ошибка — хранить тексты в сторах и пересчитывать всё при смене локали: словари должны быть реактивными, но не «размазанными» по компонентам.

### Авторизация

На клиенте нет «настоящей» авторизации: любое решение можно обойти. Поэтому логика — на сервере, а на клиенте — только состояние сессии и UX. Для SPA: OIDC PKCE, access token в памяти, refresh — в httpOnly/SameSite cookie. Для Nuxt: серверные сессии (`nuxt-auth-utils`) или BFF-прокси, чтобы токены не попадали в браузер. Гарды роутера — для UX, а не для безопасности; сервер обязан проверять доступ заново.

### Формы

Два подхода: «собрать самому» (`reactive` + правила) и библиотека. VeeValidate 4 — композиционный, хорошо ложится на `<script setup>`; FormKit — декларативный, с готовыми полями и схемами; Zod 4 — валидация схем, общая для клиента и сервера (включая Nuxt server routes). Главное правило: одна схема на клиенте и сервере, иначе валидация расходится.

### Безопасность

- **XSS**: `{{ }}` экранирует, `v-html` — нет. Никогда не вставляй пользовательский HTML без санитайзера (DOMPurify) и по возможности не вставляй вовсе.
- **CSRF**: если токен в cookie — нужен `SameSite=Lax/Strict` и CSRF-токен на мутирующих запросах.
- **CSP**: Vue требует `unsafe-eval` только для runtime-компиляции шаблонов; с SFC-сборкой можно жить без `unsafe-eval`. Для inline-стилей custom elements есть `nonce`.
- **Прототипное загрязнение**: не мержи недоверенные объекты через `Object.assign`/`reactive` без проверки ключей.

### PWA

`vite-plugin-pwa` (2.x) генерирует service worker и манифест, поддерживает `injectManifest` для кастомной логики. Помни про стратегии кэша: `CacheFirst` для статики, `NetworkFirst` для API, `StaleWhileRevalidate` для «почти статики». Обновление SW — отдельная проблема: нужен UX «доступна новая версия».

### Воркеры

Тяжёлые вычисления (парсинг больших JSON, шифрование, геометрия) — в Web Worker. В Vite: `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })` или суффикс `?worker`. Comlink превращает `postMessage` в прокси-вызовы. Ограничения: нет DOM, structured clone (нельзя функции/классы), отдельный бандл.

### Реальное время

WebSocket — для двустороннего обмена, SSE — для одностороннего потока событий (проще, проходит через HTTP/2, автоматический reconnect). Socket.IO добавляет комнаты, ack и fallback. В Vue обёртка — композабл `useSocket` с `onScopeDispose` для отписки; нельзя забывать про reconnect и идемпотентность.

### Web Components

`defineCustomElement` позволяет отдавать Vue-компоненты в чужое приложение. Ограничения: стили изолированы (Shadow DOM), `provide/inject` не работает через границу, события нужно объявлять с `emits`, а слоты — нативно. В 3.5 появились `useHost()`, `useShadowRoot()`, `shadowRoot: false`, `nonce`.

### Кастомные рендереры

`createRenderer` отделяет Vue от DOM: Canvas, WebGL, терминал, нативные платформы. Нужно реализовать `nodeOps` и `patchProp`. Это же используется в `@vue/runtime-test` и кастомных рантаймах. Тема полезна для понимания внутренностей, но в бизнес-коде нужна редко.

## Vue в сравнении с другими фреймворками (коротко, 2026)

| Критерий | Vue 3.5 | React 19 | Svelte 5 |
|---|---|---|---|
| Модель обновления | Мелкогранулярная реактивность + compiler-informed VDOM; Vapor — без VDOM (3.6 RC) | Fiber + планировщик, мемоизация вручную/компилятором | Компиляция в императивный код + руны |
| Шаблоны vs JS | Шаблоны (и JSX опционально) | JSX | Шаблоны |
| Состояние | `ref`/`reactive`, Pinia | `useState`, внешние сторы | Руны (`$state`) |
| Сильная сторона | Баланс DX, производительности и предсказуемости; единый официальный стек | Экосистема и рынок труда | Минимальный рантайм |
| Слабое место | Меньше вакансий, чем у React | Больше ручной оптимизации | Меньше готовых решений |

Цифры производительности из бенчмарков переносить на реальный проект нельзя: узкое место обычно не фреймворк, а архитектура, объём данных и количество ререндеров.

## Как читать дальше

1. Начни с [[Accessibility (a11y) & vue-a11y]] и [[Security: XSS, CSRF & CSP]] — это обязательный минимум для продакшена.
2. Затем [[Forms & Validation (VeeValidate, FormKit, Zod)]] и [[Authentication & Authorization]] — они определяют каркас приложения.
3. Инфраструктурные темы ([[Service Workers & PWA (Vite PWA)]], [[Web Workers & Comlink]], [[WebSockets, Socket.IO & SSE]]) — по мере появления задач.
4. [[Web Components & defineCustomElement]] и [[Custom Renderers & createRenderer]] — когда нужна интеграция или исследование.

## Связанное

- [[Vue]] — карта всей базы.
- [[Application Architecture]] — как эти темы встраиваются в архитектуру.
- [[Performance Optimization]] — что оптимизировать после того, как всё работает.
- [[История версий (Vue)]] — версии библиотек и статусы.
