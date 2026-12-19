---
type: meta
tags:
  - vue/meta
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vue 3

Выберите задачу. Для первого знакомства хватит одного компонента и нескольких минут.

| Цель | Первый шаг |
|---|---|
| Собрать первый экран | [[Essentials (Vue)]] → [[ref & shallowRef]] → [[watch]] |
| Выбрать подход | [[Decisions]] · [[Canonical Map]] |
| Проверить себя | [[Practice]] · [[Question Bank]] |
| Разобраться в исходниках | [[Vue Internals]] → [[00 learning roadmap]] |

## Маршруты обучения

### Первое приложение

Отмечайте шаг, когда сможете повторить его без подсказки.

- [ ] [[Essentials (Vue)]] · [[Components (Vue)]] · [[SFC]] — вывести список товаров и передать цену в карточку.
- [ ] [[ref & shallowRef]] · [[computed]] · [[watch]] — посчитать сумму и сохранить корзину при изменении.
- [ ] [[Pinia]] · [[Vue Router 5]] — открыть корзину на другой странице и сохранить выбранные позиции.
- [ ] [[Testing Strategy]] · [[Accessibility (Vue)]] — проверить работу формы с клавиатуры и написать тест.
- [ ] [[Practice]] — собрать сквозной проект и пройти шесть лабораторных.

### Другие маршруты

**Мидл → сеньор.** [[Rendering Mechanism]] → [[Reactivity in Depth]] → [[Compiler Optimizations & Static Hoisting]] → [[Performance Optimization]] → [[Data Fetching Fundamentals]] → [[TanStack Query (Vue Query)]] → [[Application Architecture]] → [[Server-Side Rendering (SSR)]] и [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]].

**Собеседования.** [[Interview]] → [[reactivity-mechanisms]] → [[lifecycle-order]] → [[slots-vs-props]] → [[custom-directive]] → [[custom-v-model]] → [[Performance Optimization]] → [[Security: XSS, CSRF & CSP]].

**Вглубь фреймворка.** [[Vue Internals]] → [[00 learning roadmap]] → разделы `99 Internals`: реактивность → рендерер → компилятор → Vapor → SSR.

---

## Карта экосистемы

Базовая линия примеров — Vue 3.5. Для экспериментальных API проверяйте статус и версию в шапке статьи. [Руководство Vue](https://vuejs.org/guide/introduction.html) и [[История версий (Vue)]] помогут сверить поведение со своим проектом.

Схема: карта всей экосистемы — кто за что отвечает и что с чем связано.

```mermaid
flowchart LR
  V["Vue 3.5"]
  V --> R["Vue Router 5"]
  V --> P["Pinia 4"]
  V --> U["VueUse 15"]
  V --> N["Nuxt 4.7"]
  V --> VB["Vite 8 + Rolldown"]
  R --> DL["Data Loaders"]
  P --> C["Pinia Colada 2"]
  N --> NI["Nitro / h3"]
  VB --> VT["Vitest 5"]
  VB --> LT["Vue Language Tools"]
```

Схема: разделы базы и их связь — с чего начинать и куда углубляться.

```mermaid
flowchart TD
  R["<b>Ядро</b><br/>реактивность · рендеринг · SFC · компоненты"]
  E["<b>Экосистема</b><br/>Router · Pinia · Nuxt · VueUse"]
  T["<b>Инструменты</b><br/>Vite · Vitest · TypeScript · DevTools"]
  P["<b>Продакшен</b><br/>SSR · тесты · производительность · безопасность"]
  R --> E --> T --> P
```

> [!info] Снимок версий на 13.12.2026
> | Компонент | Версия | Статус |
> |---|---|---|
> | **Vue** | 3.5.47 | stable (3.6.0-rc.19 — RC) |
> | **Vue Router** | 5.7.1 | stable (file-based routing в ядре) |
> | **Pinia** | 4.1.0 | stable (ESM-only) |
> | **Nuxt** | 4.7.1 | stable (Nuxt 5 — в разработке) |
> | **Vite** | 8.4.2 | stable (Rolldown как единый бандлер) |
> | **Vitest** | 5.1.2 | stable |
> | **TypeScript** | 7.0.2 | stable (нативный Go-порт) |
> | **VueUse** | 15.1.0 | stable |
> | **vue-tsc / Language Tools** | 3.4.1 | stable (v4 — alpha) |
> | **ESLint / eslint-plugin-vue** | 10.17.0 / 10.13.0 | stable |

---

## Что реально изменилось в 2025–2026

### Vue 3.6: Vapor Mode и новое ядро реактивности

Два главных изменения, которые определят Vue на ближайшие годы:

1. **Vapor Mode** — режим компиляции, который превращает SFC в прямой императивный код работы с DOM, без VNode и diff-алгоритма. Включается атрибутом `<script setup vapor>`. К beta (декабрь 2025) режим достиг паритета со стабильными возможностями VDOM-режима; на декабрь 2026 доступен в `3.6.0-rc`. Suspense в чистом Vapor-режиме не поддерживается, но Vapor-компоненты можно рендерить внутри VDOM `<Suspense>`.
2. **Реактивность на alien-signals** — `@vue/reactivity` переписана на алгоритм из alien-signals: меньше памяти, меньше лишних пересчётов, лучше работа с глубоко вложенными структурами. Это внутреннее изменение, ломать код оно не должно.

Статус 3.6: **не stable**. Официальная рекомендация — использовать Vapor точечно (тяжёлая подстраница в существующем приложении) или в небольших новых приложениях; массовую миграцию компонентов пока не советуют.

См. [[Vapor Mode (No Virtual DOM)]] и [[История версий (Vue)]].

### Экосистема: четыре крупных сдвига

| Что | Когда | Суть |
|---|---|---|
| **Vue Router 5** | 5.0.0 — 29.01.2026 | В ядро влит `unplugin-vue-router`: файловый роутинг, `definePage()`, типизированные маршруты. Для проектов на v4 без unplugin — без breaking changes. `next()` в гардах объявлен deprecated. |
| **Pinia 4** | 4.0.0 — 14.07.2026 | Только технические breaking changes: пакет стал **ESM-only**, `@vue/devtools-api` ставится отдельно. API сторов не менялся. |
| **Vite 8** | 8.0.0 — 12.03.2026 | Единый Rust-бандлер **Rolldown** + компилятор **Oxc** вместо esbuild+Rollup. Сборка в 10–30 раз быстрее, плагины Rollup совместимы. |
| **Nuxt 4.5–4.7** | 2026 | Vite 8, Rspack 2, экспериментальный SSR streaming, `nuxt/server`, sessions, Vapor-поддержка, опциональный Nitro v3. Nuxt 5 тестируется через `future.compatibilityVersion: 5`. |

Плюс: Vitest 5 (требует Vite ≥ 6.4 и Node ≥ 22.12), TypeScript 7 (Go-порт, ~10x), ESLint 10 (только flat config), VueUse 15 (удалён `templateRef`), Vue DevTools 9 (RC, интегрирован в Vite Devtools).

---

## Метаданные и карты

| Что | Зачем |
|---|---|
| [[00 MOC]] | Карта всей базы: разделы, статусы, что требует внимания. |
| [[SCHEMA]] | Обязательные поля frontmatter и правила заполнения. |
| [[TAXONOMY]] | Дерево тегов: первый тег — раздел, второй — подраздел. |
| [[Canonical Map]] | Концепция → каноническая заметка → разбор исходников. |
| [[MOC Decisions]] | Решения по стеку и версиям: что выбрано и почему. |
| [[Practice]] | Практика по разделам: задания и разборы. |

**Зачем frontmatter.** Шесть полей — `type`, `tags`, `level`, `status`, `verified`, `vue_version` — превращают папку заметок в базу, по которой можно спрашивать: «всё экспериментальное», «что не проверялось полгода», «что читать на senior». Без них Dataview видит только имена файлов, а карты разделов приходится поддерживать руками.

**Как пользоваться.** Открыл заметку — сначала смотри `level` и `status`: они говорят, для кого она и можно ли это в прод. Пишешь новую — заполни все шесть полей и возьми теги из [[TAXONOMY]] (правила — в [[SCHEMA]]). Сверил факты с документацией — обнови `verified`: по этой дате [[00 MOC]] показывает просроченное.

---

## 🧭 Навигация по базе

### 🧩 01 Core Concepts — ядро
Как Vue устроен и как на нём писать.
* [[Essentials (Vue)]] — директивы, обработка событий, формы, классы и стили.
* [[Template Syntax & Data Binding]] — интерполяция, `v-bind`, `v-html` и XSS, ограничения шаблонов.
* [[Vue Application & createApp]] — инстанс приложения, `app.config`, плагины, порядок инициализации.
* [[Rendering Mechanism]] — что происходит при рендере: VNode, patch, block tree.
* [[Virtual DOM, Compiler & Scheduler]] — компилятор, patch flags, очередь задач и `nextTick`.
* [[Reactivity vs Virtual DOM Lifecycle]] — большой разбор связи реактивности и рендера (обновление 3.5/3.6 внутри).
* [[Components (Vue)]] — props, события, слоты, `v-model`, `KeepAlive`, `Teleport`.
* [[SFC]] — `<script setup>`, макросы, стили, top-level await.
* [[Lifecycle Hooks]] — хуки Composition/Options API и SSR-специфика.
* [[Render Function]] — `h()`, JSX, VNodes.
* [[Mixins & Filters]] и [[Vue 2 to Vue 3 Migration]] — архив и миграция.

### ⚛️ 02 Composition API, Reactivity & Composables
* [[Composition API & Reactivity]] — хаб раздела.
* [[Reactivity in Depth]] — как работает прокси-реактивность и зачем `effect`.
* [[Reactivity System]] — `ref`, `reactive`, `computed`, `readonly`, `toRef`, `effectScope`.
* [[watch]] / [[watchEffect]] / [[Deep & Immediate Watchers]] / [[Cleanup & onWatcherCleanup]] — слежение и побочные эффекты.
* [[Template Refs]] / [[useTemplateRef]] / [[Component Refs & defineExpose]] — доступ к DOM и компонентам.
* [[Composables (Vue Core)]] — правила, stateful/stateless, async и паттерны проектирования.

### 🌊 03 Async UI, Suspense, SSR & SSG
* [[Async UI & Hydration]] — карта раздела.
* [[Suspense (Experimental)]] — **экспериментально** даже в 3.5.
* [[Server-Side Rendering (SSR)]] и [[Streaming SSR (Vue)]] — рендер на сервере.
* [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]] и [[Hydration Mismatches (Debugging)]] — гидрация без боли.
* [[Islands Architecture (Vue)]] и [[Server Components (Vue RSC Experimental)]] — острова и серверные компоненты.

### 🗃 04 State Management
* [[State Management Patterns]] — дерево решений: `ref` → provide/inject → Pinia → внешний стор.
* [[Local State vs Provide, Inject vs Global]] и [[Shared State with Composables]].
* [[Pinia]] — сторы, plugins, SSR, тестирование.
* [[Vuex (Legacy Archive)]], [[XState & State Machines]], [[Nanostores]].

### 🛣 05 Routing
* [[Vue Router 5]] — фактически про **v5**: файловый роутинг, типы, data loaders.
* [[Router Setup & createRouter]], [[Route Records, Params & Query]], [[Nested & Dynamic Routes]].
* [[Navigation Guards]], [[Programmatic Navigation]], [[Route Meta Fields & Scroll Behavior]].
* [[Typed Routes (unplugin-vue-router)]], [[Data Loaders (Vue Router 4.4+)]], [[Nuxt File-Based Routing]].

### 🎨 06 Styling & UI
* [[Accessibility (Vue)]] — клавиатура, фокус после навигации и сообщения формы.
* [[CSS Features (Scoped, Modules, :deep, :slotted)]] и [[v-bind in CSS (Dynamic Styles)]].
* [[Tailwind CSS & UnoCSS]], [[Transitions & TransitionGroup]], [[Animation Libraries (VueUse Motion, GSAP)]].
* [[Component Libraries]] — карта: [[shadcn-vue]], [[Reka UI (formerly Radix Vue)]], [[Nuxt UI (Tailwind-based)]], [[Vuetify]], [[PrimeVue]], [[Element Plus & Naive UI]].

### 🚀 07 Performance Optimization
* [[Performance Optimization]] — чек-лист и модель стоимости.
* [[Compiler Optimizations & Static Hoisting]], [[v-once & v-memo]], [[Props Stability & Component Updates]].
* [[Virtual Scrolling & Large Lists]], [[Code Splitting & Chunking]], [[Optimizing Large Reactive Objects]].
* [[Vapor Mode (No Virtual DOM)]] — куда движется рендеринг.

### 🧪 08 Testing
* [[Testing Strategy]] — что и на каком уровне тестировать.
* [[Vitest]], [[Vue Test Utils (VTU)]], [[Vue Testing Library]].
* [[Testing Composables]], [[Component Testing]], [[Mocking API (MSW)]].
* [[E2E Testing (Playwright, Cypress)]], [[Visual & A11y Testing (Storybook)]].

### 🏗 09 Architecture & Patterns
* [[Application Architecture]] — слои, границы модулей, структура проекта.
* [[Smart vs Presentational Components]], [[Renderless Components]], [[Compound Components (Vue)]].
* [[Dependency Injection (Provide, Inject Pattern)]], [[Plugin Architecture (Vue)]], [[Error Handling (onErrorCaptured & app.config)]].
* [[Feature-Sliced Design (FSD) in Vue]], [[Micro-frontends with Vue]].

### 🧰 10 Ecosystem, Tooling & Meta-frameworks
* [[Vite & Rolldown]], [[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]].
* [[Nuxt 4 & 5]] (по сути Nuxt 4/5), [[Nuxt Server (Nitro) & Modules]].
* [[VueUse (The Standard Library)]], [[Vue DevTools (Standalone & Vite Plugin)]].
* TypeScript: [[TypeScript with Vue]], [[Vue Language Tools (Volar)]], [[vue-tsc (Type Checking)]], [[Generic Components]].
* Качество: [[ESLint (eslint-plugin-vue) & Prettier]], [[Git Hooks (Husky, lint-staged)]], [[Monorepo (pnpm workspace, Turborepo)]].
* Документация: [[VitePress]], [[Storybook for Vue]], [[Histoire]].
* Кроссплатформа: [[Capacitor & Ionic Vue (Mobile)]], [[Tauri & Electron (Desktop)]].

### 🔄 11 Data Fetching & Caching
* [[Data Fetching Fundamentals]], [[Fetch API, Axios & Ofetch]].
* [[TanStack Query (Vue Query)]], [[Pinia Colada (Official Async State)]], [[GraphQL (Apollo Client & urql)]].
* [[Pagination & Infinite Queries]], [[Cache Invalidation & Optimistic Updates]], [[Nuxt Fetching (useFetch, useAsyncData)]].

### 🧠 12 Advanced Topics
* [[Advanced Topics]] — обзор продвинутых тем.
* [[WebSockets, Socket.IO & SSE]], [[Web Workers & Comlink]], [[Service Workers & PWA (Vite PWA)]].
* [[Accessibility (a11y) & vue-a11y]], [[Internationalization (vue-i18n)]], [[Forms & Validation (VeeValidate, FormKit, Zod)]].
* [[Authentication & Authorization]], [[Security: XSS, CSRF & CSP]].
* [[Web Components & defineCustomElement]], [[Custom Renderers & createRenderer]].

### 📚 13 Handbook
* [[Handbook (Vue)]] — рецепты, вопросы с собеседований, заготовки.
* [[Interview]] — вопросы и разборы: [[reactivity-mechanisms]], [[custom-directive]], [[custom-v-model]], [[slots-vs-props]], [[lifecycle-order]].
* [[Debugging Recipes]], [[Composables (Vue Custom)]], [[Utils (Vue)]].

### 🔬 99 Internals
* [[Vue Internals]] — устройство исходников: реактивность, рендерер, компилятор, Vapor.
* [[Vue Internals Prompt]] — как вести исследование.

---

## Статусы: что можно в прод

| Возможность | Статус на 13.12.2026 | Комментарий |
|---|---|---|
| `<script setup>`, Composition API, `defineModel`, `defineOptions`, `defineSlots` | стабильно | `defineModel` — с 3.4, `defineOptions`/`defineSlots` — с 3.3 |
| `useTemplateRef`, `useId`, `data-allow-mismatch`, lazy hydration | стабильно (3.5+) | предпочтительный способ шаблонных рефов |
| Reactive props destructure | стабильно (3.5+) | дефолты через JS-синтаксис, без `withDefaults` |
| `<Suspense>` | **экспериментально** | API может меняться; в Vapor-режиме отсутствует |
| Vapor Mode | **3.6 RC** | точечно и в новых приложениях, не для миграции |
| Vue Router 5 file-based routing | стабильно | `next()` в гардах deprecated |
| Vue Router data loaders | экспериментально | `defineBasicLoader`, `defineColadaLoader` |
| Nuxt Nitro v3 | опционально в 4.7, по умолчанию в Nuxt 5 | Nuxt 5 — в разработке |
| Vue RSC / Server Components | экспериментально | не часть стабильного Vue |
| Reactivity Transform (`$ref`) | удалён | не использовать |

---

## Как устроена база

- Нумерация папок (`01`…`14`) задаёт порядок чтения; внутри — тематические подпапки.
- `99 Internals` — исследование исходников, не учебник по API.
- Заметки пишутся под конкретную версию; в начале спорных тем стоит врезка «Актуально на…».
- Экспериментальное всегда помечено явно: Suspense, Vapor, RSC, typed query params.
- Схемы Mermaid показывают поток данных, состояния и последовательности вызовов.

## Связанное

- [[История версий (Vue)]] — таймлайн релизов и что в них появилось.
- [[Глоссарий (Vue)]] — термины на русском и английском.
- [[Полезные ссылки (Vue)]] — официальные доки, инструменты, сообщество.
- [[Frameworks]] — как Vue соотносится с React, Nuxt, Lit и Vike.
