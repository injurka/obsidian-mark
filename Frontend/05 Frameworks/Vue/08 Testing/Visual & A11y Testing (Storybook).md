---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Visual & A11y Testing (Storybook)

Сторис — это витрина компонента, песочница состояний и вход для автоматических проверок: скриншот-диффов (Chromatic) и доступности (axe-core). Один набор сторис закрывает три задачи — документацию, визуальные регрессии и a11y.

> [!info] Актуально на декабрь 2026: Storybook 11.0.5, `@storybook/vue3-vite` 11.0.5, `@storybook/addon-a11y` 11.0.5, Chromatic 18.19.1, Histoire 1.0.0-beta.6 (beta). Storybook 11 использует CSF 4 (`definePreview`/`meta.story`), CSF 3 ещё поддерживается.

## Что ловят такие тесты

| Проверка | Инструмент | Пример бага |
|---|---|---|
| Вёрстка и отступы | Chromatic | кнопка «уехала» после смены паддинга |
| Состояния | сторис + снимки | пустой список выглядит как сломанный |
| Темы и viewport | Chromatic modes | белый текст на белом в dark-теме |
| Контраст и aria | axe-core | иконка-кнопка без доступного имени |
| Фокус и клавиатура | play-функции | модалка не закрывается по Esc |

Логику, сеть и роутинг эти тесты не проверяют — это уровни [[Component Testing]] и [[E2E Testing (Playwright, Cypress)]].

Схема: путь сторис — от состояния до скриншот-диффа и ревью в CI.

```mermaid
flowchart TD
  Story["Сторис: CSF 4 и meta.story"] --> Render["Рендер в изолированном canvas"]
  Render --> Play["play: userEvent и expect"]
  Render --> Axe["axe-core через addon-a11y"]
  Play --> Ci["CI: addon-vitest в браузерном режиме"]
  Axe --> Ci
  Ci --> Snap["Chromatic: снимок для каждого mode"]
  Snap --> Diff{"Дифф с baseline?"}
  Diff -->|"нет"| Ok["Сторис принята"]
  Diff -->|"да"| Review["Ревью: принять новую норму или отклонить"]
```

## Установка

```bash
npx storybook@latest init          # сам определит Vite + Vue
npx storybook add @storybook/addon-a11y
npx storybook add @storybook/addon-vitest
```

`addon-vitest` прогоняет сторис как тесты в браузерном режиме Vitest — именно он превращает play-функции и a11y-проверки в падающий CI.

```ts
// .storybook/main.ts
import { defineMain } from '@storybook/vue3-vite/node'

export default defineMain({
  framework: '@storybook/vue3-vite',
  stories: ['../src/**/*.stories.@(ts|js)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
})
```

```ts
// .storybook/preview.ts
import addonA11y from '@storybook/addon-a11y'
import { definePreview } from '@storybook/vue3-vite'
import '../src/styles/main.css'

export default definePreview({
  addons: [addonA11y()],
  parameters: {
    controls: { expanded: true },
    a11y: { test: 'error', context: 'body' },
  },
})
```

## Stories: CSF 4

```ts
// src/components/PriceTag.stories.ts
import preview from '../../.storybook/preview'
import PriceTag from './PriceTag.vue'

const meta = preview.meta({
  title: 'UI/PriceTag',
  component: PriceTag,
  args: { amount: 4990, currency: 'RUB', loading: false },
  argTypes: { currency: { control: 'select', options: ['RUB', 'USD', 'EUR'] } },
})

export const Default = meta.story({})

export const Discounted = meta.story({
  args: { amount: 2990, oldAmount: 4990 },
})

export const Loading = meta.story({ args: { loading: true } })
```

В существующих проектах встречается CSF 3: `const meta = { component: PriceTag } satisfies Meta<typeof PriceTag>`, `export default meta`, `type Story = StoryObj<typeof meta>`. Не смешивайте форматы в одном файле, а миграцию делайте отдельной задачей.

## play-функции

`play` описывает взаимодействие и выполняется при каждом рендере: в браузере — в панели Interactions, в CI — через `addon-vitest`.

```ts
import { expect, fn, userEvent, within } from 'storybook/test'
import preview from '../../.storybook/preview'
import PrimaryButton from './PrimaryButton.vue'

const meta = preview.meta({
  component: PrimaryButton,
  args: { label: 'Купить', onClick: fn() },
})

export const Clicked = meta.story({
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Купить' }))
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
})
```

`fn()` из `storybook/test` — шпион, совместимый с `expect` оттуда же. `step('имя', async () => {})` группирует шаги в отчёте, `canvasElement` не даёт запросам утечь в интерфейс Storybook.

> [!warning] В CSF 4 есть экспериментальный `<Story>.test` (`{ canvas, userEvent, args }`) за флагом `experimentalTestSyntax`. Он не заменяет `play`: в CI используйте `play`.

## axe-core и addon-a11y

Аддон построен на axe-core и ловит до ~57 % проблем WCAG (оценка Deque): контраст, отсутствие имени у кнопки, неверные роли, `alt` у картинок.

```ts
const meta = preview.meta({
  component: PriceTag,
  parameters: { a11y: { test: 'error' } },
})
```

| `parameters.a11y.test` | Поведение |
|---|---|
| `'off'` | проверки не запускаются, панель доступна вручную |
| `'todo'` | нарушения — предупреждение, CI не падает |
| `'error'` | нарушения валят тест и сборку |

Дополнительно: `context` (селектор области, по умолчанию `body`), `config` (правила axe; правило `region` в Storybook отключено, чтобы не шумело на изолированных компонентах), `globals.a11y.manual` — отключает автопроверку при открытии сторис. Панель делит результат на Violations, Passes и **Incomplete**: последнее требует ручной проверки — axe не оценивает осмысленность текста.

## Визуальные диффы: Chromatic

Chromatic собирает сторис, делает снимки в облаке и сравнивает с baseline; диффы ревьюятся в веб-интерфейсе — принять как новую норму или отклонить.

```bash
CHROMATIC_PROJECT_TOKEN=... npx chromatic --only-changed
```

- **TurboSnap** анализирует граф импортов и снимает только затронутые компоненты — иначе счёт за снимки растёт линейно.
- **Modes** — один компонент в light/dark и на разных viewport; каждая комбинация это отдельный снимок.
- **Ревью обязательно**: без него baseline обновляют «на автомате» и тесты теряют смысл.

Безоблачная альтернатива — скриншоты в Playwright:

```ts
await expect(page.getByTestId('product-7')).toHaveScreenshot('product-7.png', {
  maxDiffPixelRatio: 0.01,
})
```

Дешевле, но baseline лежат в репозитории и зависят от шрифтов и ОС: снимайте в Docker-образе Playwright.

## Histoire как альтернатива

```ts
// histoire.config.ts
import { HstVue } from '@histoire/plugin-vue'
import { defineConfig } from 'histoire'

export default defineConfig({ plugins: [HstVue()] })
```

| | Storybook 11 | Histoire 1.0.0-beta.6 |
|---|---|---|
| Статус | стабильный | beta |
| Аддоны | огромная экосистема | минимальная |
| Визуальные диффы | Chromatic «из коробки» | нет готовой интеграции |
| a11y | `addon-a11y` + axe | нет штатного аддона |
| Формат | CSF 4 | `<script setup>`-варианты |

Histoire берите для быстрой витрины внутри Vite-проекта; для регрессий и a11y — Storybook.

## Пример

```vue
<!-- src/components/PriceTag.vue -->
<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    amount: number
    currency?: 'RUB' | 'USD' | 'EUR'
    oldAmount?: number
    loading?: boolean
  }>(),
  { currency: 'RUB', loading: false },
)

const format = (value: number) =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: props.currency,
    maximumFractionDigits: 0,
  }).format(value)

const formatted = computed(() => format(props.amount))
const formattedOld = computed(() => (props.oldAmount ? format(props.oldAmount) : ''))
</script>

<template>
  <span v-if="loading" role="status" aria-label="Загрузка цены" class="skeleton" />
  <span v-else class="price">
    <s v-if="oldAmount" class="price__old" data-testid="price-old">{{ formattedOld }}</s>
    <strong class="price__current" data-testid="price-current">{{ formatted }}</strong>
  </span>
</template>
```

```ts
// src/components/PriceTag.stories.ts
import { expect, within } from 'storybook/test'
import preview from '../../.storybook/preview'
import PriceTag from './PriceTag.vue'

const meta = preview.meta({
  component: PriceTag,
  args: { amount: 4990, currency: 'RUB' },
  parameters: { a11y: { test: 'error' } },
})

export const Default = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('price-current')).toHaveTextContent(/4\s*990/)
  },
})

export const Discounted = meta.story({
  args: { amount: 2990, oldAmount: 4990 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('price-old')).toHaveTextContent(/4\s*990/)
    await expect(canvas.getByTestId('price-current')).toHaveTextContent(/2\s*990/)
  },
})

export const Loading = meta.story({
  args: { loading: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('status')).toBeVisible()
  },
})
```

Сторис `Loading` заодно проверяет, что у скелетона есть `role="status"` — axe это подтвердит.

## Связанное

- [[Storybook for Vue]]
- [[Histoire]]
- [[Accessibility (a11y) & vue-a11y]]
- [[Vitest]]
- [[Component Testing]]
