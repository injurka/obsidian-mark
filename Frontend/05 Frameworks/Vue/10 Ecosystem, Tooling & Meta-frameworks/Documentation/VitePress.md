---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/docs
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# VitePress

VitePress — генератор статических сайтов на Vite и Vue: markdown превращается в страницы, каждая страница гидрируется как Vue-приложение. Это не «документация на реакте», а самый короткий путь получить docs-сайт с поиском, сайдбаром и подсветкой кода, не собирая фреймворк.

> [!info] Актуально на декабрь 2026: VitePress **1.6.4** (внутри Vite 5.4) — стабильная; **2.0.0-alpha.21** — альфа на Vite 8.3. Для 2.0 нужен Node 20.19+ или 22.12+ (требование Vite 8).

## Когда VitePress, а когда Nuxt

| Задача | VitePress | Nuxt |
|---|---|---|
| Документация, гайды, блог | да, из коробки | нужно собирать (Content + layout) |
| Лендинг с интерактивом | да, Vue-компоненты в markdown | да, но тяжелее |
| SSR с авторизацией и API | нет (только статика) | да |
| Деплой | любой static hosting | Node/edge/static |

VitePress — про контент: страницы это файлы `.md`, а Vue нужен для вставок и темы. Если нужен личный кабинет или серверные роуты — это Nuxt ([[Nuxt 4 & 5]]).

## Структура проекта

```bash
docs/
  .vitepress/
    config.ts        # конфиг сайта
    theme/
      index.ts       # кастомизация темы
      custom.css
  public/            # статика как есть (favicon, og)
  guide/
    index.md         # → /guide/
    getting-started.md
  api/
    index.md
  index.md           # главная
package.json
```

```bash
npm i -D vitepress
npx vitepress dev docs      # dev-сервер с HMR
npx vitepress build docs    # статика в docs/.vitepress/dist
npx vitepress preview docs  # локальный просмотр собранного
```

## Конфиг

```ts
// docs/.vitepress/config.ts
import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Insight Book',
  description: 'Документация фронтенда',
  lang: 'ru-RU',
  base: '/docs/',                 // если сайт живёт в подпапке
  head: [['link', { rel: 'icon', href: '/docs/favicon.ico' }]],
  themeConfig: {
    nav: [
      { text: 'Гайд', link: '/guide/' },
      { text: 'API', link: '/api/' },
      { text: 'GitHub', link: 'https://github.com/org/repo' },
    ],
    sidebar: {
      '/guide/': [
        { text: 'Начало', items: [{ text: 'Установка', link: '/guide/getting-started' }] },
        { text: 'Основы', items: [{ text: 'Конфигурация', link: '/guide/config' }] },
      ],
      '/api/': [{ text: 'API', items: [{ text: 'Обзор', link: '/api/' }] }],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/org/repo' }],
    search: { provider: 'local' },   // встроенный поиск, без внешнего сервиса
    outline: { level: [2, 3], label: 'На этой странице' },
    docFooter: { prev: 'Назад', next: 'Далее' },
    editLink: { pattern: 'https://github.com/org/repo/edit/main/docs/:path' },
    lastUpdated: { text: 'Обновлено' },
  },
})
```

- `base` обязателен для GitHub Pages в подпапке: без него ломаются ассеты и ссылки.
- `sidebar` объектом = разные сайдбары для разных разделов; массивом = один общий.
- `search.provider: 'local'` индексирует сайт при сборке; альтернативы (Algolia) подключаются отдельно.

## Markdown-расширения

| Синтаксис | Что делает |
|---|---|
| `::: tip` / `warning` / `danger` / `details` | цветные блоки-контейнеры |
| `::: code-group` | вкладки с несколькими вариантами кода |
| фенс с суффиксом `{1,3-4}` | подсветка строк |
| `// [!code focus]` | затемнить всё, кроме строки |
| `// [!code --]` и `// [!code ++]` | diff-подсветка |
| `[[toc]]` | оглавление страницы |
| `<<< @/snippets/foo.ts` | вставка файла целиком или фрагментом |
| `# Заголовок {#anchor}` | явный якорь |

Внутри markdown работают Vue-компоненты: `.md` компилируется в SFC, поэтому `<MyDemo />` импортируется в `<script setup>` прямо на странице.

> [!warning] Mermaid «из коробки» в 1.x нет — нужен `vitepress-plugin-mermaid` (плагин в `vite.plugins` плюс `mermaid` в зависимостях). Без него блоки mermaid отрисуются как обычный код.

## Frontmatter и главная

```md
---
layout: home

hero:
  name: Insight Book
  text: Документация
  tagline: Vue, Nuxt и всё вокруг
  actions:
    - theme: brand
      text: Начать
      link: /guide/

features:
  - title: По делу
    details: Без вводных абзацев и воды.
  - title: С примерами
    details: Рабочий код.
---
```

Полезные поля страницы: `title`, `description`, `outline: false|'deep'`, `aside: false`, `lastUpdated`, `editLink: false`.

## Тема по умолчанию и кастомизация

```ts
// docs/.vitepress/theme/index.ts
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import MyBadge from './components/MyBadge.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('MyBadge', MyBadge)
  },
} satisfies Theme
```

- CSS-переменные темы: `--vp-c-brand-1`, `--vp-c-bg`, `--vp-font-family-base` — переопределяются в `custom.css`, без форка темы.
- Для полного контроля тема пишется с нуля через `<Layout>` из `vitepress/theme` и слоты.
- Vite-конфиг внутри VitePress: `defineConfig({ vite: { plugins: [...], resolve: { alias: {...} } } })`.

## Версионирование

Встроенного версионирования нет — его собирают структурой:

```bash
docs/                  # текущая версия (v3), base '/'
  v2/                  # архив: свой config.ts и base '/v2/'
    .vitepress/config.ts
```

Варианты: отдельный инстанс на версию с разными `base`, либо одна сборка с `sidebar` по версиям. Практика: архив не пересобирают, а кладут готовую статику в `public/v2` — дешевле и не ломается при обновлении зависимостей.

## Деплой

| Хостинг | Что нужно |
|---|---|
| GitHub Pages | `base`, workflow с `npm ci && npm run docs:build`, артефакт `docs/.vitepress/dist` |
| Netlify / Vercel | build command + publish dir, `base` не нужен |

```bash
npm run docs:build && npx vitepress preview docs   # проверить перед деплоем
```

Кэш: файлы в `dist/assets` хешированы, `index.html` — нет. Значит HTML отдаётся с `no-cache`, ассеты — `immutable, max-age=31536000`.

## Как собирается страница

Схема: путь от markdown до гидрированной страницы.

```mermaid
flowchart TD
  MD["guide/page.md"] --> MIT["markdown-it: контейнеры, якоря, код"]
  MD --> FM["frontmatter"]
  MIT --> SFC["Vue SFC на страницу"]
  FM --> SFC
  SFC --> VITE["Vite build"]
  VITE --> HTML["index.html на маршрут"]
  VITE --> JS["JS-чанки и CSS"]
  HTML --> HY["гидрация при переходе"]
  JS --> HY
  HY --> SPA["SPA-навигация без перезагрузки"]
```

Каждая страница — отдельный статический HTML плюс свой чанк; после загрузки сайт ведёт себя как SPA.

> [!tip] Если страниц сотни, а контента мало, проверь размер чанка: импорт тяжёлой библиотеки в `.md` попадает в общий бандл. Тяжёлое подключай динамически внутри компонента-демо.

## Связанное

- [[Vite & Rolldown]]
- [[Nuxt 4 & 5]]
- [[Storybook for Vue]]
- [[Histoire]]
