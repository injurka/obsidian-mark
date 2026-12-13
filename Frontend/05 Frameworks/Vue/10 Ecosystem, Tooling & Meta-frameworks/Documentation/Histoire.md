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

# Histoire

Histoire — генератор каталога Vue-компонентов внутри Vite-проекта: берёт файлы `*.story.vue`, собирает из них SPA с гридом вариантов, контролами из props и переключением тем. Задуман как лёгкая альтернатива Storybook для проектов, где нужна витрина, а не инфраструктура тестирования.

> [!info] Актуально на декабрь 2026: Histoire **1.0.0-beta.6** — по-прежнему beta (`latest` в npm). Требует Node ≥ 22.12, Vite ^7 или ^8; `@histoire/plugin-vue` — Vue ^3.5.26. Стабильного 1.0 нет, API может меняться между бетками.

## Когда берут Histoire

- Компонентная библиотека или дизайн-система внутри одного Vite-проекта: нужен быстрый каталог «всё, что есть», без сборки всего Storybook.
- Демо для дизайнеров и QA: варианты в гриде, ресайз вьюпорта, тёмная тема — из коробки.
- Проект уже на Vite: Histoire переиспользует `vite.config`, алиасы и плагины, отдельная сборка не нужна.

Не берут, когда нужны визуальные диффы, a11y-проверки, аддоны и публичная документация с MDX — это к [[Storybook for Vue]].

## Установка

```bash
npm i -D histoire @histoire/plugin-vue
```

```json
{
  "scripts": {
    "story:dev": "histoire dev",
    "story:build": "histoire build",
    "story:preview": "histoire preview"
  }
}
```

## Конфиг

```ts
// histoire.config.ts
import { defineConfig } from 'histoire'
import { HstVue } from '@histoire/plugin-vue'

export default defineConfig({
  plugins: [HstVue()],
  outDir: '.histoire/dist',
  storyIgnored: ['**/node_modules/**', '**/dist/**'],
  setupFile: './histoire.setup.ts',       // глобальные app.use, стили, моки
  theme: {
    title: 'Insight UI',
    colors: { primary: '#42b883' },
  },
  tree: {
    groups: [
      { title: 'UI', include: ['**/components/ui/**'] },
      { title: 'Формы', include: ['**/components/forms/**'] },
    ],
  },
  backgroundPresets: [
    { label: 'Белый', color: '#ffffff', contrastColor: '#333333' },
    { label: 'Тёмный', color: '#111111', contrastColor: '#eeeeee' },
  ],
})
```

```ts
// histoire.setup.ts
import { createPinia } from 'pinia'
import '../src/styles/main.css'

export default function setup(app) {
  app.use(createPinia())
}
```

`setupFile` — единственное место, где подключаются провайдеры: роутер, Pinia, i18n. Без него компонент, которому нужен `useRoute`, в сторис упадёт.

## Формат сторис

История — это SFC с двумя компонентами: `<Story>` (файл) и `<Variant>` (вариант). Никаких `meta`-объектов: разметка остаётся разметкой.

```vue
<!-- src/components/ui/Button.story.vue -->
<script setup lang="ts">
import Button from './Button.vue'
</script>

<template>
  <Story
    title="UI/Button"
    :layout="{ type: 'grid', width: 220 }"
  >
    <Variant title="primary">
      <Button variant="primary">Сохранить</Button>
    </Variant>

    <Variant title="secondary">
      <Button variant="secondary">Отмена</Button>
    </Variant>

    <Variant title="disabled">
      <Button variant="primary" disabled>Сохранить</Button>
    </Variant>
  </Story>
</template>
```

- `title` задаёт путь в дереве каталога (`UI/Button` → группа UI).
- `:layout` управляет гридом: `{ type: 'grid', width: 220 }` — фиксированная ширина ячейки, `{ type: 'single' }` — по одному варианту в ряд.
- Контролы строятся из props компонента: `@histoire/plugin-vue` читает типы и генерирует поля (текст, число, boolean, select).
- Состояние варианта задаётся через props или локальный `ref` в `<script setup>` — сеттеров «от Histoire» нет, это обычный Vue.

Слоты и события работают как в приложении: обработчик `@click` в сторис виден в панели событий.

## Сборка и деплой

```bash
npx histoire build      # статика в .histoire/dist
npx histoire preview    # локальный просмотр собранного
```

Статика кладётся на любой хостинг. Histoire собирает SPA с клиентским роутингом, поэтому серверу нужен fallback на `index.html` для путей вида `/story/ui-button`.

## Сравнение со Storybook

| | Histoire 1.0.0-beta.6 | Storybook 11.0.5 |
|---|---|---|
| Формат | `<Story>`/`<Variant>` в `.story.vue` | CSF 4 в `.stories.ts` |
| Статус | beta | стабильный |
| Контролы | из props через docgen | argTypes, ручная настройка |
| Аддоны | нет экосистемы | docs, a11y, vitest, interactions, Chromatic |
| Визуальные диффы | нет | Chromatic / Playwright |
| a11y | нет | `addon-a11y` + axe |
| Документация | каталог вариантов | docs-страницы из JSDoc |
| Интеграция с Vite | использует текущий конфиг | свой сборщик внутри |
| Вес и старт | лёгкий | тяжёлый |
| Когда | витрина в проекте | библиотека, CI, регрессии |

## Ограничения beta

- **Нет аддонов** — a11y, visual regression, coverage подключать нечем; для CI это отдельные Playwright-тесты.
- **Нет MDX-документации** — только каталог вариантов и описания из JSDoc.
- **Один проект** — Histoire не умеет собирать несколько пакетов монорепо в один каталог без ручной настройки.
- **API нестабилен** — между бетками менялись опции конфига и поведение плагинов; фиксируй версию.
- **Мало примеров** — сообщество небольшое, большинство вопросов решается чтением исходников.

> [!warning] Не строй на Histoire обязательный шаг CI: beta-версия может сломать сборку каталога при обновлении зависимостей. Держи её как dev-инструмент, стабильность проверок — на Storybook или Playwright.

## Как это устроено

Схема: Histoire собирает сторис из файлов проекта и отдаёт их одним SPA.

```mermaid
flowchart LR
    F["*.story.vue в src/"] --> COL["collector Histoire"]
    CFG["histoire.config.ts"] --> COL
    COL --> VITE["Vite build (текущий конфиг)"]
    SETUP["histoire.setup.ts: Pinia, router, CSS"] --> VITE
    VITE --> SPA["SPA-каталог"]
    SPA --> GRID["грид вариантов и контролы"]
    SPA --> EV["панель событий"]
    SPA --> STATIC[".histoire/dist — статика"]
```

Схема: конфиг и setup-файл влияют на сборку, а сам каталог — обычное Vue-приложение с роутингом по дереву сторис.

```mermaid
sequenceDiagram
    participant D as Разработчик
    participant H as histoire dev
    participant V as Vite
    participant B as Браузер
    D->>H: правка Button.story.vue
    H->>V: инвалидация модуля
    V-->>B: HMR-патч
    B->>B: перерисовка только варианта
    D->>B: переключение темы и ширины
    B->>B: состояние хранится в URL сторис
```

Dev-цикл Histoire — обычный Vite HMR; состояние просмотра живёт в URL, поэтому ссылку на конкретный вариант можно отправить коллеге.

## Связанное

- [[Storybook for Vue]]
- [[Visual & A11y Testing (Storybook)]]
- [[Component Testing]]
- [[Vite & Rolldown]]
