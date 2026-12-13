---
type: meta
tags:
  - vue/meta
  - vue/history
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# История версий Vue и экосистемы

Хронология ключевых релизов с фокусом на то, что реально влияет на код. Даты — публикация пакета в npm (для минорных релизов может отличаться от даты анонса на день-два).

Схема: таймлайн релизов, по которому видно, как ускорялась экосистема после 2023 года.

```mermaid
gantt
  title Линии Vue 3 и ключевые релизы экосистемы
  dateFormat YYYY-MM-DD
  axisFormat %Y
  section Vue 3
  3.2 script setup     :2021-08-09, 2023-05-10
  3.3 generics         :2023-05-11, 2023-12-28
  3.4 defineModel      :2023-12-29, 2024-09-02
  3.5 память и SSR     :2024-09-03, 2026-12-13
  3.6 RC Vapor         :2025-07-12, 2026-12-13
  section Экосистема
  Router 4.4 loaders   :2024-06-21, 2026-01-28
  Router 5             :2026-01-29, 2026-12-13
  Pinia 4              :2026-07-14, 2026-12-13
  Vite 8               :2026-03-12, 2026-12-13
```

> [!info] Проверено 13.12.2026 по npm registry и официальным release notes. Последняя стабильная версия Vue — **3.5.47** (03.12.2026), последний pre-release — **3.6.0-rc.19** (11.12.2026).

## Vue: мажорные и минорные релизы

| Версия | Дата | Главное |
|---|---|---|
| 3.0 «One Piece» | 2020-09-18 | Полный редизайн: Composition API, Proxy-реактивность, `createApp`, Teleport, Suspense (экспериментально), TypeScript |
| 3.1 | 2021-06-07 | `onServerPrefetch`, миграция с `@vue/composition-api`, исправления SSR |
| 3.2 | 2021-08-09 | `<script setup>` **стабилен**, `defineCustomElement`, `v-memo`, `effectScope`, `v-bind()` в CSS |
| 3.3 «Rurouni Kenshin» | 2023-05-11 | Generic-компоненты (`generic="T"`), `defineOptions`, `defineSlots`, типизированные слоты, `defineModel` (экспериментально), `toValue` |
| 3.4 «Slam Dunk» | 2023-12-29 | Новый парсер шаблонов (~2x быстрее), `defineModel` **стабилен**, same-name shorthand (`:id` = `:id="id"`), рефакторинг реактивности (точнее триггеры) |
| 3.5 | 2024-09-03 | Реактивность: −56% памяти, до 10x быстрее на больших массивах; reactive props destructure **стабилен**; `useId`, `useTemplateRef`, `onWatcherCleanup`, `data-allow-mismatch`, lazy hydration, `defer` у Teleport, улучшенные custom elements |
| 3.6 | alpha 2025-07-12 → beta 2025-12-23 → rc.1 2026-07-18 → rc.19 2026-12-11 | **Vapor Mode** (feature-complete с beta), **реактивность на alien-signals**, `defineVaporComponent`/`defineVaporAsyncComponent`/`defineVaporCustomElement` |

### 3.2 — «script setup» становится нормой

- `<script setup>` — рекомендованный синтаксис SFC: меньше boilerplate, лучший вывод типов.
- `defineCustomElement` — Vue-компонент как Web Component.
- `v-memo` — точечная мемоизация поддерева в `v-for`.
- `effectScope` — группировка эффектов для композаблов вне компонента.
- `v-bind()` в `<style>` — CSS-переменные из реактивного состояния.

### 3.3 — TypeScript-дружелюбие

- `generic="T extends ..."` в `<script setup>` — типизированные generic-компоненты (`List<T>`, `Table<T>`).
- `defineOptions({ inheritAttrs, name })` — опции компонента без второго `<script>`.
- `defineSlots<{ default(props): any }>()` — типизация слотов, включая параметры.
- `defineModel()` — экспериментальный сахар для `v-model` (стал стабильным в 3.4).

### 3.4 — производительность и `defineModel`

- Переписанный парсер шаблонов: ~2x быстрее компиляция.
- Реактивность: точнее трекинг эффектов, меньше лишних пересчётов `computed`.
- `defineModel()` — **стабилен**: `const model = defineModel<string>()`.
- Same-name shorthand: `<img :src>` вместо `<img :src="src">`.
- Улучшения `defineProps` с деструктуризацией.

### 3.5 — память, SSR и рефы

- Реактивность: −56% потребления памяти, до 10x быстрее операции с большими глубоко реактивными массивами; исправлены «висящие» computed в SSR.
- **Reactive props destructure стал стабильным**: `const { count = 0 } = defineProps<Props>()`, доступ компилируется в `props.count`.
- `useId()` — стабильные ID для SSR/гидрации.
- `useTemplateRef()` — рефы по строковому ID, поддержка динамических `ref`.
- Lazy hydration: `defineAsyncComponent({ hydrate: hydrateOnVisible() })`.
- `data-allow-mismatch` — подавление ожидаемых hydration-варнингов.
- `onWatcherCleanup()` — очистка в вотчерах без `onCleanup`-аргумента.
- `<Teleport defer>` — телепорт в элемент, который отрендерится позже.
- Custom elements: `useHost()`, `useShadowRoot()`, `shadowRoot: false`, `nonce`, `configureApp`.

### 3.6 — Vapor Mode и alien-signals

- **Vapor Mode**: SFC компилируется в прямые DOM-операции, без VNode/diff. Включается `<script setup vapor>`.
  - Два способа использования: `createVaporApp(App)` (без VDOM-рантайма) или `createApp(App).use(vaporInteropPlugin)` (Vapor-компоненты внутри VDOM-приложения).
  - Не поддерживает: Options API, `app.config.globalProperties`, `getCurrentInstance()` (возвращает `null`), `@vue:xxx`-хуки на элементах; Suspense отсутствует в чистом Vapor-режиме.
  - Кастомные директивы — другой интерфейс: `(node, value?: () => any, arg?, modifiers?) => (() => void) | void`.
  - К beta реализованы SSR-гидрация, async components, Transition, KeepAlive, Teleport; сторонние бенчмарки — на уровне Solid и Svelte 5.
- **Реактивность на alien-signals**: ядро `@vue/reactivity` портировано с alien-signals — меньше аллокаций, лучше масштабирование.
- Статус: pre-release. Официально не рекомендуют мигрировать существующие компоненты; допустимо точечное использование и небольшие новые приложения.

## Экосистема: таймлайн

### Vue Router

| Версия | Дата | Что дало |
|---|---|---|
| 4.0 | 2020-12-07 | `createRouter`, `history`-фабрики, Composition API, удалён `*`-роут |
| 4.4 | 2024-06-21 | **Data Loaders**: `defineBasicLoader`, `defineColadaLoader` |
| 5.0 | 2026-01-29 | `unplugin-vue-router` **влит в ядро**: файловый роутинг, `definePage()`, типизированные маршруты. Для v4-проектов без unplugin — без breaking changes |
| 5.7.1 | 2026-12-11 | Текущая: page tree builder, data loaders v2, experimental typed query params, `createDynamicResolver` |

Deprecated: `next()` в навигационных гардах (с 5.0.3) — возвращай значение из гарда.

### Pinia

| Версия | Дата | Что дало |
|---|---|---|
| 2.0 | 2021-10-27 | Замена Vuex: setup- и option-сторы, devtools, TS |
| 2.1–2.3 | 2022–2024 | `storeToRefs`, SSR-улучшения, HMR, `$subscribe` |
| 3.0 | 2025-02-11 | Отказ от Vue 2, обновление зависимостей, ESM-сборка |
| 4.0 | 2026-07-14 | **ESM-only**, `@vue/devtools-api` как отдельная зависимость, переписанные ошибки/варнинги (Nostics) |
| 4.1.0 | 2026-10-14 | `getStores()`, предупреждение при dispose заменённого стора |

### Nuxt

| Версия | Дата | Что дало |
|---|---|---|
| 3.0 | 2022-11-16 | Nitro, авто-импорты, `useFetch`/`useAsyncData`, модули |
| 3.10–3.21 | 2024–2026 | Стабильная 3.x-ветка, LTS 3.21.11 |
| 4.0 | 2025-07-15 | Новая структура `app/`, совместимость с 3.x через `compatibilityVersion` |
| 4.5 | 2026-07-18 | Vite 8, Rspack 2/Rsbuild, экспериментальный SSR streaming, `useLayout`, named views, коды ошибок |
| 4.6 | 2026-10-05 | `nuxt/server` (серверо-агностичность), типизированный `$fetch`, sessions, поддержка Vapor, Nuxt CLI v4 |
| 4.7 | 2026-11-23 | Опциональный Nitro v3, экспериментальный WebMCP, типы/линт в dev overlay, валидация runtimeConfig |
| 5.x | в разработке | Nitro v3 и h3 v2 по умолчанию, server auto-imports opt-in; тест через `future.compatibilityVersion: 5` |

### Сборка и тесты

| Инструмент | Версии | Ключевое |
|---|---|---|
| Vite | 5.0 (2023-11-16) → 6.0 (2024-11-26) → 7.0 (2025-06-24) → **8.0 (2026-03-12)** → 8.4.2 | Vite 8: единый бандлер Rolldown (Rust) + Oxc, 10–30x быстрее, плагины Rollup совместимы |
| Rolldown | 1.5.0 (2026-12-10) | Бандлер, на котором стоит Vite 8 |
| Vitest | 2.0 (2024-07-08) → 3.0 (2025-01-16) → 4.0 (2025-10-22) → **5.0 (2026-09-03)** | Vitest 5: Vite ≥ 6.4, Node ≥ 22.12, `vi.mock` внутри функций — ошибка, `test.sequential` удалён |
| TypeScript | 7.0.2 (2026-07-08) | Нативный порт на Go: 8–12x быстрее, меньше памяти, LSP |
| ESLint | 9.0 (2024-04-05) → **10.0 (2026-02-06)** | Только flat config; `eslint-plugin-vue` 10.x |
| VueUse | 12 (2024-11-27) → 13 (2025-03-10) → 14 (2025-10-22) → **15.0 (2026-09-16)** | VueUse 15: удалён `templateRef`, нет Node 20 |
| Vue Language Tools | vue-tsc 2 → **3.0 (2025-07-01)** → 3.4.1 | Стабильная 3.x; ветка 4.0 — alpha (декабрь 2026) |
| Vue DevTools | 9.0.0-rc (декабрь 2026) | Интеграция с Vite Devtools, поддержка Vapor |

## Удалено и устарело

| Что | Когда | Чем заменить |
|---|---|---|
| Vue 2 (2.7.16) | EOL 31.12.2023 | Vue 3 + `@vue/compat` для миграции |
| Filters (`{{ x \| currency }}`) | Удалены в 3.0 | `computed` / функции |
| `$listeners`, `.native` | Удалены в 3.0 | `$attrs`, `emits` |
| `Vue.set` / `Vue.delete` | Удалены в 3.0 | Proxy-реактивность |
| `functional` template-компоненты | Удалены в 3.0 | Обычные компоненты / render-функции |
| Reactivity Transform (`$ref`, `$computed`) | Удалён в 3.4 | `ref()`/`computed()` явно |
| `withDefaults` | Не удалён, но не нужен | Дефолты в деструктуризации props (3.5+) |
| `next()` в гардах роутера | Deprecated с 5.0.3 | `return false` / `return { name }` |
| `test.sequential` | Удалён в Vitest 5 | `concurrent: false` |
| `templateRef` из VueUse | Удалён в VueUse 15 | `useTemplateRef` / обычный `ref` |

## Как обновляться: практический чек-лист

1. **Vue 3.4 → 3.5.** Ничего ломающего. Проверь деструктуризацию props (теперь реактивна по умолчанию) и замени `withDefaults` на JS-дефолты. Перейди на `useTemplateRef`, если используешь динамические `ref`.
2. **Vue 3.5 → 3.6.** Пока только по желанию: 3.6 в RC. Если пробуешь Vapor — отдельные «регионы» приложения, не смешивай с VDOM-компонентами глубоко.
3. **Vue Router 4 → 5.** Если не использовал `unplugin-vue-router` — апгрейд без изменений кода. Если использовал — переезжай на импорты из `vue-router` и файловый роутинг в ядре. Замени `next()` на возврат значений в гардах.
4. **Pinia 3 → 4.** Проверь ESM-совместимость тулинга и добавь `@vue/devtools-api` в зависимости, если он нужен плагинам.
5. **Vite 7 → 8.** Сначала попробуй `rolldown-vite` на Vite 7, затем обнови. Проверь `esbuild`/`rollupOptions` (авто-конвертация есть, но edge-cases возможны) и Node ≥ 20.19/22.12.
6. **Vitest 4 → 5.** Убедись, что `vi.mock` вызывается на верхнем уровне файла; замени `test.sequential` на `concurrent: false`.
7. **ESLint 9 → 10.** Убедись, что конфиг — `eslint.config.js`; проверь версии `eslint-plugin-vue` и `typescript-eslint`.

## Что ждём дальше

- **Vue 3.6 stable** — после RC-цикла; тогда Vapor станет официально доступным режимом (пока с оговорками).
- **Nuxt 5** — Nitro v3 / h3 v2, server auto-imports opt-in; миграционный флаг уже доступен в Nuxt 4.2+.
- **Vue Router 5.x** — стабилизация типизированных query params и page tree builder.
- **Vue Language Tools 4** — alpha с декабря 2026.

## Связанное

- [[Vue]] — карта базы знаний.
- [[Глоссарий (Vue)]] — термины.
- [[Vue 2 to Vue 3 Migration]] — детали миграции с двойки.
- [[Vapor Mode (No Virtual DOM)]] — практический разбор режима.
- [[Vue Router 5]] — роутер: v4 и v5.
