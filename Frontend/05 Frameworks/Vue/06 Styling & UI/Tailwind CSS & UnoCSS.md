---
type: note
tags:
  - vue/styling
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Tailwind CSS & UnoCSS

Два способа не писать CSS руками в Vue-проекте: Tailwind 4 — утилитарный фреймворк с CSS-first конфигом, UnoCSS — движок, который генерирует те же классы из пресетов и позволяет добавлять свои правила, атрибутивный синтаксис и иконки. Оба работают на этапе сборки: в бандл попадают только использованные классы.

> [!info] Актуально на декабрь 2026: Tailwind CSS 4.3.5 (Oxide-движок, CSS-first), UnoCSS 66.14.0 (`@unocss/preset-wind4`), Vite 8.4.2.

Схема: как утилита попадает в бандл — токены задают namespace, сканер находит класс буквально в коде, и только найденные правила уезжают в CSS.

```mermaid
flowchart TD
  CFG["@theme: --color-brand-500"] --> GENU["Tailwind: утилиты из namespace"]
  SRC["шаблон: bg-brand-500 px-4"] --> SCAN
  GENU --> SCAN["сканер: ищет класс в коде"]
  SRC --> UNO["UnoCSS: пресеты и shortcuts"]
  UNO --> VU["virtual:uno.css"]
  SCAN --> HIT["класс найден"]
  SCAN --> MISS["имя из переменной"]
  HIT --> CSS["правило в utilities"]
  MISS --> NONE["класс не сгенерирован"]
  CSS --> OUT["в бандл только использованные классы"]
  VU --> OUT
```

## Tailwind 4: что изменилось относительно 3.x

| Аспект | Tailwind 3 | Tailwind 4 |
|---|---|---|
| Конфиг | `tailwind.config.js` | `@theme` в CSS, JS-конфиг только через `@config` |
| Импорт | `@tailwind base/components/utilities` | `@import "tailwindcss"` |
| Движок | JS/PostCSS | Oxide на Rust |
| Поиск классов | `content: [...]` вручную | автоматически по проекту, с учётом `.gitignore` |
| Свои утилиты | `plugin()` в JS | `@utility name { ... }` |
| Свои варианты | `addVariant()` | `@custom-variant name (&:hover)` |
| Токены | `theme.extend` | CSS-переменные `--color-*`, `--font-*` |

## Установка в Vite + Vue

```bash
bun add tailwindcss @tailwindcss/vite
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
})
```

```css
/* src/assets/main.css */
@import "tailwindcss";

@theme {
  --color-brand-50: oklch(0.97 0.02 265);
  --color-brand-500: oklch(0.62 0.19 265);
  --color-brand-900: oklch(0.32 0.12 265);
  --font-display: "Inter Variable", system-ui, sans-serif;
  --radius-card: 14px;
  --breakpoint-3xl: 120rem;
}
```

## `@theme` и дизайн-токены

`@theme` — не просто набор переменных: имя переменной определяет, какие утилиты появятся. Namespace задаёт префикс класса.

| Namespace | Что генерирует | Пример |
|---|---|---|
| `--color-*` | `bg-*`, `text-*`, `border-*`, `fill-*` | `--color-brand-500` → `bg-brand-500` |
| `--font-*` | `font-*` | `--font-display` → `font-display` |
| `--radius-*` | `rounded-*` | `--radius-card` → `rounded-card` |
| `--breakpoint-*` | варианты `sm:`… | `--breakpoint-3xl` → `3xl:*` |
| `--shadow-*`, `--ease-*`, `--animate-*` | `shadow-*`, `ease-*`, `animate-*` | `--animate-fade: fade 200ms` |

Три правила, которые чаще всего нарушают:

- `@theme` должен быть на верхнем уровне файла — не внутри селектора и не внутри `@media`.
- Для обычных CSS-переменных, которым не нужны утилиты, используйте `:root`, а не `@theme`.
- Убрать дефолтную палитру: `--color-*: initial;` внутри `@theme`, затем объявить свои.

Tailwind генерирует и обычные CSS-переменные, поэтому токен доступен в произвольных значениях и в инлайн-стилях: `class="bg-[var(--color-brand-500)]"`, `style="color: var(--color-brand-500)"`. Это же делает токены совместимыми с `v-bind()` — см. [[v-bind in CSS (Dynamic Styles)]].

## Интеграция с Vue SFC

### Классы в шаблоне

```vue
<script setup lang="ts">
type Tone = 'ok' | 'warn' | 'err'

defineProps<{ tone: Tone }>()

// статическая карта: детектор видит полные имена классов
const toneClass: Record<Tone, string> = {
  ok: 'bg-emerald-500 text-white',
  warn: 'bg-amber-400 text-amber-950',
  err: 'bg-red-600 text-white',
}
</script>

<template>
  <span class="rounded-full px-2 py-0.5 text-xs" :class="toneClass[tone]">...</span>
</template>
```

```vue
<!-- ❌ склейка строки: класс bg-emerald-500 никогда не попадёт в CSS -->
<span :class="`bg-${tone}-500`" />

<!-- ✅ статическая карта или проверенный safelist -->
<span :class="toneClass[tone]" />
```

### `@apply` в `<style scoped>`

Tailwind 4 не видит тему внутри изолированного блока стилей — нужен `@reference` на файл, где подключён `@import "tailwindcss"` (путь относительный, от самого SFC).

```vue
<style scoped>
@reference "../assets/main.css";

.btn {
  @apply inline-flex items-center gap-2 rounded-card px-4 py-2 font-medium;
}
</style>
```

`@reference` подтягивает токены и утилиты для компиляции `@apply`, но не дублирует CSS в бандле. Без него сборка упадёт с «Cannot apply unknown utility class».

## Порядок со scoped и каскад

- Утилиты живут в глобальном слое `@layer utilities` и имеют специфичность `0,1,0`.
- Scoped-правило компилируется в `.btn[data-v-f3f3eg9]` — специфичность `0,2,0`.
- Итог: `<style scoped>` всегда перебивает утилиты из шаблона, а утилиты перебивают базовые стили.

Практические следствия:

- Поправить утилиту из `<style scoped>` легко, обратное — нет.
- Точечно поднять утилиту: модификатор `!` в конце класса — `bg-red-500!`.
- Не держите в одном компоненте два источника правды: либо утилиты в шаблоне, либо классы в `<style>`.
- Tailwind 4 раскладывает свои стили по CSS-слоям, поэтому пользовательский CSS вне слоя выигрывает у `utilities` без `!important`.

## Purge: что попадает в бандл

Tailwind 4 сканирует проект сам и не требует `content`. Проблемы возникают только с динамическими именами.

- Полные имена классов должны встречаться в коде буквально — в шаблоне, в TS-константах, в markdown.
- Для внешней библиотеки: `@source "../node_modules/@acme/ui";`; исключить каталог — `@source not "../legacy";`.
- Принудительно оставить классы: `@source inline("bg-brand-500 border-brand-500");` (4.1+).
- Проверка после сборки: `grep -c "bg-brand-500" dist/assets/*.css`.

## UnoCSS

UnoCSS — не набор утилит, а движок: пресет описывает правила, движок генерирует CSS по найденным в коде классам. Из этого следуют и сильные, и слабые стороны.

```bash
bun add -D unocss
```

```ts
// uno.config.ts
import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetWind4,
  transformerVariantGroup,
} from 'unocss'

export default defineConfig({
  presets: [
    presetWind4(),          // Tailwind 4-совместимый синтаксис
    presetAttributify(),    // атрибутивный режим
    presetIcons({ scale: 1.2 }),
  ],
  transformers: [transformerVariantGroup()],
  shortcuts: {
    btn: 'inline-flex items-center gap-2 rounded-lg px-4 py-2 font-medium',
    card: 'rounded-xl border border-gray-200 p-4 dark:border-gray-800',
  },
})
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import UnoCSS from 'unocss/vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue(), UnoCSS()],
})
```

```ts
// main.ts
import 'virtual:uno.css'
```

Пресеты: `presetWind3` — Tailwind 3-совместимость, `presetWind4` — Tailwind 4, `presetMini` — минимальный набор правил. Старые `presetUno` и `presetWind` объявлены deprecated и переименованы в `presetWind3`.

### Attributify

```vue
<button
  text-sm font-medium
  bg-brand-500 hover:bg-brand-600
  px-4 py-2 rounded-lg
>
  Сохранить
</button>
```

Плюс — шаблон читается как список свойств, минус — невалидный HTML и трудности с грепом. Для точечного отключения есть префикс: `presetAttributify({ prefix: 'u' })` → `u-text-sm`.

### Изоляция вместо глобального файла

```ts
UnoCSS({
  mode: 'vue-scoped',
  vueScoped: { styleOrder: 'after' },
})
```

В режиме `vue-scoped` сгенерированный CSS вставляется в `<style scoped>` компонента, а не в глобальный файл. `styleOrder: 'after'` (по умолчанию) — утилиты идут после стилей SFC и побеждают при равной специфичности; `'before'` — наоборот, стили SFC побеждают.

## Tailwind vs UnoCSS

| Критерий | Tailwind CSS 4 | UnoCSS 66 |
|---|---|---|
| Модель | фиксированный набор утилит, эталон синтаксиса | движок правил, синтаксис задают пресеты |
| Конфиг | CSS-first `@theme`, JS только через `@config` | `uno.config.ts`, тема в `theme` |
| Совместимость | эталон | `presetWind3`, `presetWind4`, `presetMini` |
| Свои правила | `@utility`, плагины | `rules`, `shortcuts`, `variants` |
| Attributify | нет | `presetAttributify` |
| Иконки | нет (нужен отдельный плагин) | `presetIcons` через Iconify |
| Слои и scoped | `@layer`, обычный каскад | опция `layers`, режим `vue-scoped` |
| Экосистема | огромная: плагины forms, typography, контейнеры | пресеты typography, web-fonts, rem-to-px |
| Когда брать | стандарт, дизайнеры и вакансии знают его | нужны атрибуты, иконки, свои правила, несколько пресетов |

## Пример: карточка

```vue
<!-- Tailwind -->
<template>
  <article class="rounded-card border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
    <h3 class="font-display text-lg font-semibold text-gray-900 dark:text-gray-50">{{ title }}</h3>
    <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">{{ text }}</p>
    <button class="mt-3 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-900">
      Открыть
    </button>
  </article>
</template>
```

Тот же результат на UnoCSS — через shortcut `card` и `btn` из `uno.config.ts`: `op-60` вместо `text-gray-600` и никаких повторов классов в разметке.

## Связанное

- [[v-bind in CSS (Dynamic Styles)]]
- [[CSS Features (Scoped, Modules, :deep, :slotted)]]
- [[CSS-in-JS in Vue]]
- [[Component Libraries]]
- [[Nuxt UI (Tailwind-based)]]
