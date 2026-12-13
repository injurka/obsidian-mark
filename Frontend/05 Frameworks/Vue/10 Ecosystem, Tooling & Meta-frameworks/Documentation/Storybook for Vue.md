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

# Storybook for Vue

Storybook — среда разработки компонентов в изоляции: каждый компонент рендерится в отдельном iframe со своими props, а рядом живут документация и интерактивные тесты. Для Vue это способ увидеть состояние «ошибка», «пусто», «загрузка» без поднятия всего приложения и без ручного клика по страницам.

> [!info] Актуально на декабрь 2026: Storybook **11.0.5**, `@storybook/vue3-vite` 11.0.5 (peer: Vite ^6/^7/^8, TypeScript ^5.9/^6/^7). Формат сторис — **CSF 4** (`definePreview` + `preview.meta`/`meta.story`); CSF 3 ещё поддерживается. Аддоны версионируются вместе с ядром: `@storybook/addon-a11y` 11.0.5.

## Установка и структура

```bash
npx storybook@latest init          # определит Vite + Vue и создаст .storybook/
npx storybook add @storybook/addon-a11y
npx storybook add @storybook/addon-vitest
```

```bash
.storybook/
  main.ts        # фреймворк, список сторис, аддоны
  preview.ts     # глобальные decorators, parameters, стили
  preview-head.html
src/components/
  PriceTag.vue
  PriceTag.stories.ts
package.json     # scripts: storybook, build-storybook
```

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
import { definePreview } from '@storybook/vue3-vite'
import addonA11y from '@storybook/addon-a11y'
import '../src/styles/main.css'

export default definePreview({
  addons: [addonA11y()],
  parameters: { controls: { expanded: true }, backgrounds: { default: 'light' } },
})
```

`main.ts` отвечает за сборку (что считать сторис, какие аддоны включить), `preview.ts` — за окружение: глобальные стили, провайдеры, дефолтные параметры.

## CSF 4: как пишется сторис

```ts
// src/components/PriceTag.stories.ts
import preview from '../../.storybook/preview'
import PriceTag from './PriceTag.vue'

// meta — фабрика уровня файла: общие args, argTypes, decorators
const meta = preview.meta({
  component: PriceTag,
  args: { amount: 4990, currency: 'RUB', loading: false },
  argTypes: {
    currency: { control: 'select', options: ['RUB', 'USD', 'EUR'] },
    loading: { control: 'boolean' },
  },
})

export const Default = meta.story({})

export const Discounted = meta.story({
  args: { amount: 2990, oldAmount: 4990 },
})

export const Loading = meta.story({
  args: { loading: true },
})
```

| Часть | Что задаёт |
|---|---|
| `component` | какой компонент рендерить; из него выводятся argTypes |
| `args` | значения props/слотов по умолчанию, общие для файла |
| `argTypes` | контролы в панели (select, boolean, text) и описание |
| `decorators` | обёртки: провайдер, роутер, ширина, тема |
| `parameters` | настройки аддонов: a11y, viewport, backgrounds, docs |
| `meta.story({...})` | конкретная сторис; свои `args`, `play`, `render` |

`render` нужен, когда компонент не рендерится «как есть» — например, требует слот или провайдер:

```ts
export const WithSlot = meta.story({
  render: (args) => ({
    components: { PriceTag },
    setup: () => ({ args }),
    template: '<PriceTag v-bind="args"><template #note>цена дня</template></PriceTag>',
  }),
})
```

## Args, контроль и взаимодействие

```ts
// src/components/SearchBox.stories.ts
import { expect, fn, userEvent, within } from 'storybook/test'
import preview from '../../.storybook/preview'
import SearchBox from './SearchBox.vue'

const meta = preview.meta({
  component: SearchBox,
  args: { onSubmit: fn() },
})

export const TypesAndSubmits = meta.story({
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByRole('searchbox')

    await userEvent.type(input, 'vue')
    await expect(input).toHaveValue('vue')

    await userEvent.keyboard('{Enter}')
    await expect(args.onSubmit).toHaveBeenCalledWith('vue')
  },
})
```

- `play` выполняется при каждом рендере сторис: в браузере — в панели Interactions, в CI — через `@storybook/addon-vitest`.
- `fn()` создаёт мок-функцию, которую видно в панели Actions и можно проверить в `play`.
- `within(canvasElement)` ограничивает запросы областью сторис — без него `getByRole` поймает элементы самой панели.

> [!warning] `play` — это тест поведения, а не снапшот. Если проверка зависит от анимации или таймера, дождись состояния явно (`await waitFor(...)`), иначе в CI будет флак.

## Аддоны, которые нужны на практике

| Аддон | Зачем |
|---|---|
| `@storybook/addon-docs` | страница документации из JSDoc, argTypes и сторис |
| `@storybook/addon-a11y` | axe-core прямо в панели, отчёт по контрасту и aria |
| `@storybook/addon-vitest` | сторис как тесты в браузерном режиме Vitest |
| `@storybook/addon-interactions` | отладка `play` по шагам |
| `viewports`, `backgrounds` | проверка адаптива и тёмной темы |
| Chromatic | визуальные диффы и ревью UI в PR |

Визуальные регрессии и a11y-проверки как процесс — в [[Visual & A11y Testing (Storybook)]].

## Storybook или Histoire

| | Storybook 11 | Histoire 1.0.0-beta.6 |
|---|---|---|
| Статус | стабильный, 11 мажоров | beta |
| Формат | CSF 4 (TS-файлы) | `<Story>`/`<Variant>` в `.story.vue` |
| Аддоны | большая экосистема | почти нет |
| Визуальные диффы | Chromatic | нет штатных |
| a11y | `addon-a11y` | нет |
| Скорость старта | заметно тяжелее | лёгкий, тот же Vite-конфиг |
| Когда брать | библиотека, CI-регрессии, документация | быстрая витрина внутри проекта |

Обе смотрят на компоненты, но решают разные задачи: Storybook — про процесс и проверки, Histoire — про «посмотреть глазами» ([[Histoire]]).

## Сборка и деплой

```bash
npm run storybook          # dev на 6006
npm run build-storybook    # статика в storybook-static/
```

Статику кладут на GitHub Pages, Netlify или внутренний хостинг: это обычные файлы, сервер не нужен. Для PR-ревью удобнее Chromatic — он держит baseline и показывает диффы по сторис.

Если сайт живёт в подпапке, базовый путь нужно задать на этапе сборки — иначе ассеты и iframe отдадут 404.

## Как это работает

Схема: сторис собирается Vite, рендерится в iframe, а аддоны и CI читают один и тот же рантайм.

```mermaid
flowchart TD
  ST["*.stories.ts (CSF 4)"] --> VITE["Vite + vue3-vite"]
  PREV["preview.ts: definePreview"] --> VITE
  VITE --> MG["Storybook manager"]
  MG --> IF["iframe: preview"]
  IF --> ADD["аддоны: a11y, interactions, viewport"]
  ADD --> PANEL["панели и отчёты"]
  IF --> VT["addon-vitest в CI"]
  VT --> CI["упавший CI на play и axe"]
```

Одна сборка сторис обслуживает и ручной просмотр, и автоматические проверки — поэтому `play` и a11y-правила не дублируются.

> [!tip] Держи сторис рядом с компонентом (`Component.stories.ts`), а не в отдельной папке: при рефакторинге файл переезжает вместе с компонентом, и не появляется «мёртвых» сторис от удалённых компонентов.

## Связанное

- [[Visual & A11y Testing (Storybook)]]
- [[Histoire]]
- [[Component Testing]]
- [[Vue Test Utils (VTU)]]
- [[Vitest]]
