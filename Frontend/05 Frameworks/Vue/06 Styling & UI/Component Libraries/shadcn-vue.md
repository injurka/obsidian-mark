---
type: note
tags:
  - vue/styling
  - vue/styling/ui-libs
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# shadcn-vue

shadcn-vue — не библиотека компонентов, а набор исходников: CLI копирует код компонента в ваш репозиторий, и дальше вы владеете им полностью. Под капотом — Reka UI (поведение и доступность), Tailwind CSS (стили) и CVA (варианты).

> [!info] Актуально на декабрь 2026: shadcn-vue 2.9.0, Reka UI 2.12.0, Tailwind CSS 4.3.5, class-variance-authority 0.7.1.

## Философия

- **Код — ваш.** Компоненты лежат в `src/components/ui`, вы правите их как обычный код проекта.
- **Нет зависимости.** В `package.json` нет `shadcn-vue`: обновление библиотеки не может сломать ваш UI.
- **Нет версий и мажоров.** Обновления приходят как изменения в репозитории-источнике; вы переносите их вручную через diff.
- **Стиль — часть кода.** Любая правка (отступ, радиус, цвет) делается в вашем файле, а не через пропсы-исключения.

| Критерий | Библиотека-зависимость | shadcn-vue |
|---|---|---|
| Где живёт код | в `node_modules` | в вашем репозитории |
| Обновление | `bun update` | вручную, по diff |
| Breaking changes | прилетают с мажором | не прилетают |
| Кастомизация глубже пропсов | форк или `:deep()` | правка файла |
| Время на старт | ноль | нужен CLI и структура |

Схема: путь copy-paste компонента — CLI копирует файл, а поведение и стили приходят из Reka UI, CVA и Tailwind.

```mermaid
flowchart TD
  CLI["bunx shadcn-vue add button dialog"] --> FILES["Код в src/components/ui: ваш репозиторий"]
  FILES --> REKA["Reka UI: Primitive, DialogRoot, data-state"]
  FILES --> CVA["CVA: варианты variant и size"]
  FILES --> TW["Tailwind: утилиты и CSS-переменные темы"]
  REKA --> BTN["Button.vue: поведение и доступность"]
  CVA --> BTN
  TW --> BTN
  CN["cn: twMerge и clsx"] --> BTN
  BTN --> USE["variant, class и as-child на месте вызова"]
  USE --> OWN["Обновления вручную по diff, без мажоров"]
```

## Стек

- **Reka UI** — примитивы: фокус-трап, клавиатура, ARIA, `data-state`. См. [[Reka UI (formerly Radix Vue)]].
- **Tailwind CSS** — все стили утилитами, без отдельного CSS-файла на компонент. См. [[Tailwind CSS & UnoCSS]].
- **CVA** (`class-variance-authority`) — описание вариантов как функции.
- **`cn()`** — склейка классов с разрешением конфликтов (`tailwind-merge` + `clsx`).

## Установка и CLI

```bash
# Tailwind 4 в Vite-проекте
bun add tailwindcss @tailwindcss/vite

# инициализация: создаст components.json, cn(), CSS-переменные
bunx shadcn-vue@latest init

# добавление компонентов
bunx shadcn-vue@latest add button dialog table
```

```json
// components.json — только для CLI, в рантайме не используется
{
  "$schema": "https://shadcn-vue.com/schema.json",
  "style": "new-york",
  "typescript": true,
  "tailwind": {
    "css": "src/assets/index.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui"
  },
  "iconLibrary": "lucide"
}
```

Алиас `@` должен работать и в Vite (`resolve.alias`), и в `tsconfig` (`paths`) — CLI проверяет это при `init` и предупредит, если алиас не настроен.

## `cn()` и зачем нужен tailwind-merge

```ts
// src/lib/utils.ts
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

`clsx` собирает условные классы, `twMerge` убирает конфликты: из `px-2 px-4` останется `px-4`, а не оба — именно поэтому внешний `class` может переопределить вариант компонента.

## Темизация

Тема — это CSS-переменные в двух наборах (`:root` и `.dark`), которые Tailwind 4 превращает в утилиты через `@theme inline`.

```css
/* src/assets/index.css */
@import "tailwindcss";

:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --radius: 0.625rem;
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --border: oklch(1 0 0 / 12%);
}

/* связка переменных с утилитами: bg-background, text-foreground, bg-primary */
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-border: var(--border);
  --radius-lg: var(--radius);
}
```

Переключение темы — класс `dark` на `<html>` (через `useDark()` из `@vueuse/core` или свой composable). Смена брендового цвета — правка `--primary` в одном месте.

## Пример: Button целиком

```ts
// src/components/ui/button/index.ts
import { cva, type VariantProps } from 'class-variance-authority'

export { default as Button } from './Button.vue'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
        destructive: 'bg-destructive text-white shadow-xs hover:bg-destructive/90',
        outline: 'border border-border bg-background shadow-xs hover:bg-primary/5',
        ghost: 'hover:bg-primary/5',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3',
        lg: 'h-10 rounded-md px-6',
        icon: 'size-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
```

Компонент зависит от Reka UI, `cn` и соседнего `index.ts` с вариантами кнопки. Объявим только те свойства `Primitive`, которые передаём дальше.

```vue
<!-- src/components/ui/button/Button.vue -->
<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { Primitive, type PrimitiveProps } from 'reka-ui'
import { cn } from '@/lib/utils'
import { buttonVariants, type ButtonVariants } from '.'

interface Props {
  as?: PrimitiveProps['as']
  asChild?: boolean
  variant?: ButtonVariants['variant']
  size?: ButtonVariants['size']
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), { as: 'button' })
</script>

<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    :class="cn(buttonVariants({ variant: props.variant, size: props.size }), props.class)"
  >
    <slot />
  </Primitive>
</template>
```

```vue
<!-- использование -->
<script setup lang="ts">
import { Button } from '@/components/ui/button'
</script>

<template>
  <!-- вариант и размер -->
  <Button variant="outline" size="sm">Отмена</Button>

  <!-- as-child: рендерится RouterLink, стили и поведение — от кнопки -->
  <Button as-child>
    <RouterLink to="/projects/new">Создать проект</RouterLink>
  </Button>

  <!-- внешний class переопределяет внутренний благодаря cn() -->
  <Button class="w-full">Войти</Button>
</template>
```

`Primitive` из Reka UI — ключевая деталь: он рендерит нужный тег (`as`) или пробрасывает пропсы в дочерний элемент (`asChild`), поэтому кнопка может быть ссылкой без потери доступности.

## Плюсы

- Полный контроль: любой компонент правится без форка и `:deep()`.
- Доступность приходит из Reka UI — фокус, клавиатура, ARIA.
- Нет лишнего в бандле: только скопированные компоненты.
- Единый визуальный язык с Tailwind-токенами.
- Легко построить собственный враппер и реестр компонентов команды.

## Минусы

- Обновления вручную: чем больше компонентов скопировано, тем дороже синхронизация.
- Ответственность за баги и a11y-регрессии — на вас.
- Нужна дисциплина: без дизайн-токенов и code review компоненты быстро расходятся по стилям.
- Компоненты дизайнера не «из коробки»: DataTable — это обёртка над TanStack Table, а не готовый грид.
- Один мейнтейнер проекта — риск для долгой поддержки.

## Когда не брать

- Нужен полный набор готовых компонентов к завтрашнему дню — берите дизайн-систему.
- Проект без Tailwind и без планов на него.
- Команда не готова поддерживать собственную UI-библиотеку.

## Связанное

- [[Reka UI (formerly Radix Vue)]]
- [[Tailwind CSS & UnoCSS]]
- [[Component Libraries]]
- [[Nuxt UI (Tailwind-based)]]
- [[CSS-in-JS in Vue]]
