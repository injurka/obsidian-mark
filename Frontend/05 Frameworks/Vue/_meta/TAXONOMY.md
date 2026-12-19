---
type: meta
tags:
  - vue/meta
  - vue/meta/taxonomy
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# Таксономия тегов

Дерево тегов базы. Тег — это не «красиво», а ось агрегации: по нему строятся [[00 MOC|MOC-карты]] и запросы Dataview. Счётчики разделов ориентировочные. Для актуального списка откройте карту раздела.

## Правила

1. Первый тег — **раздел**: `vue/core`, `vue/router`, `vue/state` и т. д. Он есть у каждой заметки раздела.
2. Второй тег — **подраздел**, если он есть: `vue/state/pinia`, `vue/ecosystem/typescript`.
3. Третий — **сквозная тема** только при необходимости: `vue/legacy`, `vue/meta/schema`.
4. Новые теги не выдумывать на ходу: сначала добавить сюда с описанием, потом ставить.
5. Тег не равен папке: папка — физическое хранение, тег — смысловая ось. Обычно совпадают, но `vue/legacy` собирает заметки из разных папок.

## Разделы и подразделы

| Тег | Заметок | Что собирает |
|---|---:|---|
| `vue/core` | 54 | Ядро: шаблоны, компоненты, SFC, жизненный цикл, рендер |
| `vue/core/essentials` | 15 | Директивы, события, формы, классы/стили |
| `vue/core/api-styles` | 4 | Composition API, Options API, `setup()` |
| `vue/core/directives` | 5 | Встроенные и кастомные директивы, приоритеты |
| `vue/core/components` | 12 | Props, события, слоты, `v-model`, KeepAlive, Teleport |
| `vue/core/sfc` | 4 | Устройство `.vue`-файла, стили, `script setup` |
| `vue/core/macros` | 7 | `defineProps`, `defineEmits`, `defineModel`, `defineOptions`, `defineSlots` |
| `vue/core/lifecycle` | 4 | Хуки Composition/Options API, SSR-цикл |
| `vue/core/render` | 4 | `h()`, JSX, VNodes, компиляция шаблонов |
| `vue/reactivity` | 27 | Реактивность, вотчеры, рефы, композаблы |
| `vue/reactivity/system` | 10 | `ref`, `reactive`, `computed`, `readonly`, `effectScope` |
| `vue/reactivity/watchers` | 6 | `watch`, `watchEffect`, flush-режимы, очистка |
| `vue/reactivity/refs` | 3 | Шаблонные рефы, `useTemplateRef`, `defineExpose` |
| `vue/reactivity/composables` | 5 | Правила, паттерны, async-композаблы |
| `vue/async` | 9 | Suspense, SSR, гидрация, islands, RSC |
| `vue/state` | 13 | Управление состоянием |
| `vue/state/pinia` | 7 | Pinia: сторы, плагины, SSR, тесты |
| `vue/state/external` | 3 | Vuex (legacy), XState, Nanostores |
| `vue/router` | 11 | Vue Router 5, файловый роутинг, гарды, data loaders |
| `vue/styling` | 14 | Стили, transitions, UI-библиотеки |
| `vue/styling/ui-libs` | 7 | Vuetify, PrimeVue, Reka UI, shadcn-vue, Nuxt UI, Element/Naive |
| `vue/performance` | 9 | Компилятор, Vapor, виртуализация, профилирование |
| `vue/testing` | 9 | Vitest, VTU, Testing Library, MSW, E2E |
| `vue/architecture` | 9 | Слои, DI, плагины, FSD, микрофронтенды |
| `vue/ecosystem` | 18 | Vite, Nuxt, VueUse, DevTools, документация, кроссплатформа |
| `vue/ecosystem/typescript` | 4 | Типизация SFC, Volar, `vue-tsc`, generic-компоненты |
| `vue/ecosystem/code-quality` | 3 | ESLint/Prettier, git hooks, монорепо |
| `vue/ecosystem/docs` | 3 | VitePress, Storybook, Histoire |
| `vue/ecosystem/cross-platform` | 2 | Capacitor/Ionic, Tauri/Electron |
| `vue/data` | 8 | Data fetching: TanStack Query, Colada, GraphQL, Nuxt |
| `vue/advanced` | 11 | a11y, i18n, auth, формы, безопасность, PWA, workers, WebSockets, Web Components |
| `vue/handbook` | 18 | Рецепты, вопросы с собеседований, утилиты |
| `vue/handbook/interview` | 6 | Разборы вопросов |
| `vue/handbook/snippets` | 3 | Готовые компоненты |
| `vue/handbook/composables` | 4 | Свои композаблы |
| `vue/handbook/utils` | 2 | Утилиты |
| `vue/internals` | 160 | Разбор исходников Vue |
| `vue/internals/foundations` | 7 | Философия фреймворка, reactivity-first, compiler-informed |
| `vue/internals/reactivity` | 19 | `@vue/reactivity` изнутри |
| `vue/internals/runtime` | 30 | Runtime core: VNode, renderer, scheduler |
| `vue/internals/runtime-dom` | 9 | DOM-рендерер, работа с атрибутами и событиями |
| `vue/internals/compiler` | 15 | Парсер, AST, трансформации, codegen |
| `vue/internals/sfc` | 11 | Компилятор SFC и `script setup` |
| `vue/internals/ssr` | 9 | SSR и гидрация изнутри |
| `vue/internals/vapor` | 11 | Vapor Mode: компилятор и рантайм |
| `vue/internals/typescript` | 7 | Внутренние типы и вывод |
| `vue/internals/performance` | 5 | Модель стоимости, память, бенчмарки |
| `vue/internals/tooling` | 8 | Монорепо, сборка, CI |
| `vue/internals/ecosystem` | 4 | Интеграции: router, pinia, devtools, unplugin |
| `vue/internals/legacy` | 4 | Vue 2 и compat-сборка |
| `vue/internals/tracing` | 6 | Как трассировать исходники |
| `vue/internals/research` | 7 | Личные исследования и сравнения |
| `vue/internals/meta` | 6 | Карта, роадмап, глоссарий интерналсов |

## Сквозные теги

| Тег | Заметок | Что собирает |
|---|---:|---|
| `vue/legacy` | 3 | Vue 2, mixins/filters, Vuex |
| `vue/practice` | 8 | Хаб практики, лаборатории, банк вопросов |
| `vue/decision` | 10 | Решения по стеку: сравнение вариантов, критерии, стоимость |
| `vue/meta` | 5 | Схема, таксономия, история, глоссарий, ссылки |
| `vue/meta/schema` | 1 | Схема метаданных |
| `vue/meta/taxonomy` | 1 | Таксономия тегов |
| `vue/glossary` | 1 | Глоссарий |
| `vue/history` | 1 | История версий |
| `vue/links` | 1 | Полезные ссылки |
| `vue/meta/canon` | 1 | Карта канонов (MOC) |
| `vue/moc` | 17 | MOC-файлы (исключаются из запросов) |

## Служебные поля вместо тегов

- Уровень (`basic`/`middle`/`senior`/`internals`/`meta`) — в `level`, не в теге.
- Стабильность (`stable`/`experimental`/`legacy`/`meta`) — в `status`.
- Дата проверки — в `verified`.
- Канон для внутренностей — в `canonical`.

Так запросы остаются простыми: `FROM #vue/router WHERE level = "senior"` вместо десятков комбинаций тегов.

## Полезные запросы

Все теги с количеством (Dataview):

```dataview
TABLE length(rows) AS "Заметок"
FROM #vue AND -#vue/moc
FLATTEN file.tags AS tag
GROUP BY tag
SORT length(rows) DESC
```

Заметки без тега раздела (должно быть пусто):

```dataview
LIST
FROM #vue AND -#vue/moc
WHERE !any(map(file.tags, (t) => startswith(t, "vue/")))
```

## Связанное

- [[SCHEMA]] — поля frontmatter и правила.
- [[00 MOC]] — карты разделов.
- [[Canonical Map]] — соответствие «концепция → канон → исходники».
