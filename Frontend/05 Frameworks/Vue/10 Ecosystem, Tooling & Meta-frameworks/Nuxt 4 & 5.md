---
type: note
tags:
  - vue/ecosystem
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Nuxt 3+
  - Nuxt 3
  - Nuxt 4
  - Nuxt 5
---

# Nuxt 4 и 5

Nuxt — мета-фреймворк над Vue: файловый роутинг, авто-импорты, SSR/SSG и собственный серверный слой (Nitro) уже собраны в один инструмент. Чистый Vue даёт UI-слой; всё, что вокруг — сборка, маршруты, серверный рендер, деплой — в Nuxt решено один раз и одинаково для всех проектов.

> [!info] Актуально на декабрь 2026: Nuxt 4.7.1 (2026-11-30), ветка 3.x — LTS 3.21.11. Nuxt 5 в разработке, часть его изменений уже включается флагом `future.compatibilityVersion: 5`. Внутри — Vue 3.5.47 и Vite 8 (Rolldown).

## Что Nuxt добавляет к Vue

| Задача | Чистый Vue | Nuxt 4 |
|---|---|---|
| Роутинг | `vue-router` руками, файл на маршрут | `app/pages/` — роут из пути файла |
| Импорты | явные в каждом файле | авто-импорт компонентов, композаблов, `ref` |
| SSR | `vue/server-renderer` + свой сервер | Nitro, гидрация, `useAsyncData`/`useFetch` |
| Серверный API | отдельный бэкенд | `server/api/` на h3 |
| SEO и мета | `@unhead/vue` вручную | `useHead`, `useSeoMeta`, `useHeadSafe` |
| Конфиг окружений | `import.meta.env` | `runtimeConfig` + `.env` по слоям |
| Деплой | свой пайплайн | 15+ пресетов Nitro (Node, Cloudflare, Deno, Bun) |

## Эволюция: 3 → 4 → 5

| Версия | Главное |
|---|---|
| **3.0** (2022) | Vue 3, Nitro, авто-импорты, `defineNuxtConfig`, `useFetch` |
| **3.12–3.16** | авто-регистрация слоёв из `~~/layers`, алиасы `#layers/*` |
| **4.0** (2025) | структура `app/`, каталог `shared/`, раздельные контексты app и server |
| **4.5** (2026-07-18) | Vite 8, Rspack 2/Rsbuild, SSR streaming (экспериментально), `useLayout`, unhead v3 |
| **4.6** (2026-10-05) | серверо-агностичный код через `nuxt/server`, sessions, поддержка Vue Vapor, Nuxt CLI v4 |
| **4.7** (2026-11-23) | опциональный Nitro v3, WebMCP (экспериментально), валидация `runtimeConfig`, typecheck в dev overlay |
| **5** | в разработке; Nitro v3 по умолчанию, server-автоимпорты opt-in, Options API вырезается из бандла |

Ветки 3.x и 4.x живут параллельно: 3.21.x получает только исправления, новые возможности — в 4.x. Миграция 3 → 4 не требует переносить файлы: Nuxt определяет старую структуру сам (исключение — уже заданный `srcDir`).

## Структура `app/`

```bash
app/                 # srcDir по умолчанию
  assets/            # обрабатывается сборщиком
  components/        # авто-импорт
  composables/       # авто-импорт
  layouts/           # обёртки страниц
  middleware/        # навигационные гарды
  pages/             # файловый роутинг
  plugins/           # инициализация при старте приложения
  utils/             # авто-импорт хелперов
  app.vue
  app.config.ts
  error.vue
server/              # rootDir, не app/ — другой рантайм
  api/  routes/  middleware/  plugins/  utils/  types/
shared/              # код и типы, общие для Vue и Nitro
  utils/  types/
layers/  modules/  public/  content/
nuxt.config.ts
```

- `~` и `@` указывают на `app/`, `~~` и `@@` — на корень проекта. `server/`, `shared/`, `layers/`, `modules/`, `public/` лежат в корне намеренно: `server/` исполняется в другом контексте, и его типы не должны смешиваться с клиентскими.
- `server/` и `app/` нельзя импортировать друг в друга: серверный код не увидит `window`, клиентский — `node:fs`. Общий код — только через `shared/`.

## Auto-imports

Nuxt импортирует без явных строк: `app/components/`, `app/composables/`, `app/utils/`, `server/utils/`, плюс API Vue (`ref`, `computed`, `watch`) и Nuxt (`useFetch`, `useState`, `navigateTo`). В бандл попадает только использованное — это не глобальная регистрация.

```vue
<script setup lang="ts">
// ничего не импортировано: ref, computed и useFetch подставлены
const count = ref(0)
const double = computed(() => count.value * 2)
const { data } = await useFetch('/api/hello')
</script>
```

| Что отключить | Опция |
|---|---|
| Все авто-импорты | `imports: { autoImport: false }` (остаётся явный `import { ref } from '#imports'`) |
| Только свой код, API Vue — оставить | `imports: { scan: false }` (ломает переопределения в слоях) |
| Авто-импорт компонентов | `components: { dirs: [] }` |

Явный импорт всегда доступен через алиас `#imports` — удобно для линтеров и тестов, где магия нежелательна.

> [!warning] Авто-импортированные `ref`/`computed` не разворачиваются в шаблоне, если лежат не на верхнем уровне. Это правило Vue, а не Nuxt: `v-for="item in items"` по массиву рефов даст `Ref`, а не значение.

## Конвенции, которые нельзя обойти

- **`pages/`** — каждый `.vue` становится маршрутом; `[id].vue` — параметр, `[...slug].vue` — catch-all, `(group)/` — группа без сегмента URL.
- **`layouts/`** — `default.vue` применяется ко всем страницам, свой layout включается `definePageMeta({ layout: 'admin' })`.
- **`middleware/`** — гарды навигации; `.global.ts` выполняется всегда, остальные — по имени в `definePageMeta`.
- **`plugins/`** — код, который должен выполниться до монтирования; `*.client.ts` и `*.server.ts` ограничивают среду.
- **`composables/` + `utils/`** — авто-импорт; вложенные папки дают префикс в имени (`composables/user/useAuth.ts` → `useUserAuth`).

## `future.compatibilityVersion: 5`

Флаг с Nuxt 4.2 включает поведение Nuxt 5 на текущей версии:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  future: { compatibilityVersion: 5 },
})
```

Что меняется: Vite Environment API, регистрозависимый роутинг, `ssrErrorBoundary`, `payloadExtraction: 'client'`, `clearNuxtState` сбрасывает к начальному значению, типизированные страницы и `$fetch`, серверные авто-импорты выключаются, Options API компилируется прочь, `baseUrl` в tsconfig игнорируется.

> [!tip] Включай флаг отдельной веткой и прогоняй e2e: половина изменений — про типы и дефолты, которые ломаются молча.

## Nitro v3 опционально

С 4.7 сервер можно собрать на Nitro v3 (в Nuxt 5 он по умолчанию). Переключатель — зависимость в `package.json`: есть `nitro` → v3, есть только `nitropack` → v2. Код приложения не меняется, `nitroLegacy` (включён по умолчанию) держит совместимость с h3 v1 и авто-импортами v2. Переносить серверный код на `nuxt/server` стоит заранее — см. [[Nuxt Server (Nitro) & Modules]].

## Экосистема модулей

Модуль — npm-пакет, который через `defineNuxtModule` дописывает компоненты, плагины, серверные роуты и конфиг. Ставится одной строкой в `modules`:

```ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@pinia/nuxt', '@vueuse/nuxt', '@nuxt/image'],
})
```

| Модуль | Зачем |
|---|---|
| `@nuxt/ui` 4.13.2 | компоненты на Reka UI + Tailwind 4, формы, иконки |
| `@nuxt/image` | `<NuxtImg>`, `<NuxtPicture>`, оптимизация и провайдеры |
| `@nuxt/content` | markdown/MDC как источник страниц |
| `@nuxtjs/i18n` | локали, префиксы роутов, `$t` |
| `@pinia/nuxt` | Pinia со SSR-гидрацией и авто-импортами |
| `@vueuse/nuxt` | авто-импорт композаблов VueUse |
| `@nuxt/devtools` 4.3.0 | панель разработчика внутри приложения |

## Когда Nuxt, а когда чистый Vue

Схема: дерево решений — когда мета-фреймворк окупается, а когда добавляет лишний слой.

```mermaid
flowchart TD
    A{"Нужны SSR, SEO или серверный API?"} -->|"нет"| B{"Это одна страница или встраиваемый виджет?"}
    A -->|"да"| C{"Свой бэкенд уже существует?"}
    B -->|"да"| D["Чистый Vue + Vite"]
    B -->|"нет"| E["Vue + vue-router, CSR"]
    C -->|"да"| F["SSR только для мета-тегов?"]
    C -->|"нет"| G["Nuxt: pages, server/api, деплой"]
    F -->|"да"| H["Vue + vite-ssg или пререндер"]
    F -->|"нет"| G
```

Схема: два контекста одного проекта — Vue-приложение и Nitro-сервер — и единственная разрешённая связь между ними через HTTP-вызов.

```mermaid
flowchart LR
    subgraph APP["app/ — Vue-приложение"]
        PAGES["pages/"] --> LAYOUTS["layouts/"]
        LAYOUTS --> COMPONENTS["components/"]
        COMPOSABLES["composables/ + utils/"] --> COMPONENTS
    end
    subgraph SRV["server/ — Nitro"]
        MW["middleware/"] --> ROUTES["api/ + routes/"]
        ROUTES --> DATA["storage и кэш"]
    end
    COMPOSABLES -->|"useFetch"| ROUTES
    ROUTES -->|"JSON"| COMPOSABLES
    BUILD["nuxt build"] --> APP
    BUILD --> SRV
    SRV --> OUT[".output/ — standalone сервер"]
```

## Связанное

- [[Nuxt Server (Nitro) & Modules]]
- [[Server-Side Rendering (SSR)]]
- [[Typed Routes (unplugin-vue-router)]]
- [[Vue DevTools (Standalone & Vite Plugin)]]
- [[VueUse (The Standard Library)]]
