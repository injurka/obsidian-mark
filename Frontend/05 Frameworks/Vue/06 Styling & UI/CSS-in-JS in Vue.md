---
type: note
tags:
  - vue/styling
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# CSS-in-JS in Vue

В React CSS-in-JS — мейнстрим: styled-components и emotion решают там проблему «стили рядом с компонентом». В Vue эту проблему уже решил SFC, поэтому runtime-подход почти не прижился, а на его месте стоят scoped-стили, CSS-модули, утилитарные классы и zero-runtime решения вроде vanilla-extract.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). vanilla-extract (`@vanilla-extract/vite-plugin` 5.2.6) — активен; `@vue-styled-components/core` 1.13.3 — комьюнити-порт; `pinceau` 0.18.10 — без релизов с ноября 2024, для новых проектов не рекомендуется.

Схема: дерево выбора — от «стили зависят от пропсов» до vanilla-extract и рантайм-решений, которые в Vue оправданы только при переносе кода из React.

```mermaid
flowchart TD
  Q0["Нужно стилизовать компонент"] --> Q1{"Стили зависят от пропсов?"}
  Q1 -->|"нет"| A["style scoped или module"]
  Q1 -->|"да"| Q2{"Что именно нужно?"}
  Q2 -->|"варианты"| B["CVA или tailwind-variants"]
  Q2 -->|"дизайн-система"| C["vanilla-extract: .css.ts"]
  A --> Q3{"Что ещё нужно?"}
  B --> Q3
  C --> Q3
  Q3 -->|"токены и слои"| D["CSS-переменные, @layer"]
  Q3 -->|"перенос из React"| E["styled-components"]
  Q3 -->|"ничего"| F["runtime CSS-in-JS не нужен"]
```

## Почему runtime CSS-in-JS в Vue редок

- **Co-location уже есть.** `<template>`, `<script setup>` и `<style>` лежат в одном файле — стили не нужно «приносить» в компонент через JS.
- **Изоляция из коробки.** `<style scoped>` и `<style module>` дают локальные имена без рантайма, см. [[CSS Features (Scoped, Modules, :deep, :slotted)]].
- **Рантайм платит за каждый инстанс.** Вставка правил в `<style>` и хэширование классов выполняются при создании компонента; на списке из тысячи строк это заметно.
- **SSR.** При стриминге HTML нужно собирать критический CSS и вычищать вставленные правила — в Vue-мире эту инфраструктуру никто не поддерживает.
- **Экосистема.** Vuetify, PrimeVue, Element Plus, Nuxt UI построены на CSS-файлах, CSS-переменных и утилитах. Стилизованные компоненты с ними не дружат.
- **Инструменты.** HMR, DevTools и подсветка `<style>` в редакторе работают из коробки; для CSS-in-JS нужны отдельные плагины.

Отсюда рабочий вывод: в Vue выбирают не «CSS-in-JS или CSS», а «какой слой абстракции поверх CSS».

## Что используют вместо

| Подход | Где живут стили | Рантайм | Изоляция |
|---|---|---|---|
| `<style scoped>` | SFC | нет | атрибут `data-v-*` |
| `<style module>` | SFC | нет | хэш класса |
| Утилиты + CVA | шаблон + TS-файл вариантов | нет | нет (глобальные классы) |
| CSS-переменные + `@layer` | глобальный CSS | нет | по соглашению |
| vanilla-extract | `.css.ts` рядом с компонентом | нет (сборка) | хэш класса |
| styled-components-порт | TS/JS компонент | да | хэш класса |

## Варианты без рантайма: CVA

Самый частый «CSS-in-JS-подобный» API в Vue — не стилизация компонента, а функция, возвращающая классы по пропсам.

```ts
// ui/button.ts
import { cva, type VariantProps } from 'class-variance-authority'

export const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
  {
    variants: {
      variant: {
        solid: 'bg-brand-500 text-white hover:bg-brand-900',
        ghost: 'bg-transparent text-brand-500 hover:bg-brand-50',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4',
      },
    },
    defaultVariants: { variant: 'solid', size: 'md' },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
```

Сохраните предыдущий блок в `ui/button.ts` и установите `class-variance-authority`. Вынесем типы вариантов в отдельные свойства. Компилятору SFC достаточно увидеть имена пропсов в самом компоненте.

```vue
<!-- ui/Button.vue -->
<script setup lang="ts">
import { buttonVariants, type ButtonVariants } from './button'

const props = defineProps<{
  label: string
  variant?: ButtonVariants['variant']
  size?: ButtonVariants['size']
}>()
</script>

<template>
  <button :class="buttonVariants({ variant: props.variant, size: props.size })">
    {{ label }}
  </button>
</template>
```

`tailwind-variants` (4.1.0) решает то же самое, но с описанием слотов — на нём построена темизация Nuxt UI, см. [[Nuxt UI (Tailwind-based)]].

## Состояния через data-атрибуты

Второй приём, который в React решают пропсами-в-стили, в Vue делают атрибутом и CSS-селектором:

```vue
<script setup lang="ts">
import { ref } from 'vue'

const open = ref(false)
</script>

<template>
  <section class="panel" :data-state="open ? 'open' : 'closed'">
    <button class="panel__trigger" @click="open = !open">Детали</button>
    <div class="panel__body">...</div>
  </section>
</template>

<style scoped>
.panel__body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.2s ease;
}

.panel[data-state='open'] .panel__body {
  grid-template-rows: 1fr;
}

@media (prefers-reduced-motion: reduce) {
  .panel__body {
    transition: none;
  }
}
</style>
```

Такой подход работает в SSR (атрибут приходит в HTML), не требует JS-стилей и нормально сочетается с `prefers-reduced-motion`. Именно на `data-state` построены headless-библиотеки — см. [[Reka UI (formerly Radix Vue)]].

## Zero-runtime: vanilla-extract

Единственный CSS-in-JS, который в Vue-проектах выглядит уместно: `.css.ts` компилируется Vite-плагином в обычный CSS на этапе сборки, в рантайме остаются только строки классов.

```ts
// styles/theme.css.ts
import { createTheme, createThemeContract } from '@vanilla-extract/css'

// контракт: имена переменных типизированы, значения задаёт тема
export const vars = createThemeContract({
  color: { bg: null, fg: null, accent: null },
  radius: null,
})

export const light = createTheme(vars, {
  color: { bg: '#ffffff', fg: '#16161a', accent: '#5b8cff' },
  radius: '12px',
})

export const dark = createTheme(vars, {
  color: { bg: '#0b0b0f', fg: '#f2f2f5', accent: '#7aa2ff' },
  radius: '12px',
})
```

```ts
// components/card.css.ts
import { style } from '@vanilla-extract/css'
import { vars } from '../styles/theme.css'

export const card = style({
  background: vars.color.bg,
  color: vars.color.fg,
  borderRadius: vars.radius,
  padding: 16,
})
```

```vue
<script setup lang="ts">
import { card } from './card.css'
</script>

<template>
  <div :class="card">карточка</div>
</template>
```

Переключение темы — класс на `<html>`: `document.documentElement.classList.add(dark)`. Никакого JS-слоя стилизации при этом нет.

## «CSS-in-CSS»: переменные и слои

Если нужен только один уровень абстракции, хватает нативных средств: CSS-переменные как токены, `@layer` для порядка, `:where()` для нулевой специфичности.

```css
@layer tokens, base, components, utilities;

@layer tokens {
  :root {
    --color-bg: #ffffff;
    --color-fg: #16161a;
    --space-4: 16px;
  }

  :root[data-theme='dark'] {
    --color-bg: #0b0b0f;
    --color-fg: #f2f2f5;
  }
}

@layer components {
  .card {
    background: var(--color-bg);
    color: var(--color-fg);
    padding: var(--space-4);
  }
}
```

Это дешевле любого CSS-in-JS по рантайму и полностью совместимо с SSR и [[v-bind in CSS (Dynamic Styles)]].

## Стилизованные компоненты: что есть и чего ждать

```ts
// @vue-styled-components/core: работает, но это рантайм
import styled from '@vue-styled-components/core'

const Button = styled('button', { color: String })`
  background: ${(props) => props.color};
  padding: 8px 16px;
`
```

Что важно знать до того, как брать такой инструмент:

- Классы считаются в рантайме, SSR требует отдельного плагина для переноса стилей в HTML.
- Типизация пропсов в шаблонных строках слабая: `props.color` — `any` без ручных дженериков.
- Экосистема: один мейнтейнер, редкие релизы; совместимость с будущими версиями Vue не гарантирована.
- `pinceau` (Nuxt) решал ту же задачу через токены и варианты, но последний релиз — ноябрь 2024, в новых проектах не берите.

## Стоимость решений

| Решение | Рантайм | SSR | Типизация | Цена внедрения |
|---|---|---|---|---|
| `<style scoped>` | нет | работает | нет (только CSS) | нулевая |
| CSS-модули | нет | работает | `Record<string, string>` | низкая |
| Tailwind + CVA | нет | работает | хорошая (варианты) | нужен билд-плагин |
| vanilla-extract | нет | работает | сильная (токены) | средняя: `.css.ts` + Vite-плагин |
| styled-components-порт | да | плагин | слабая | высокая |

Правило выбора простое: если стили зависят от пропсов — берите варианты классов (CVA) или data-атрибуты; если нужна типизированная дизайн-система на много компонентов — vanilla-extract; runtime CSS-in-JS в Vue оправдан только при переносе кода из React и то с оговорками.

## Связанное

- [[CSS Features (Scoped, Modules, :deep, :slotted)]]
- [[Tailwind CSS & UnoCSS]]
- [[v-bind in CSS (Dynamic Styles)]]
- [[Component Libraries]]
- [[shadcn-vue]]
