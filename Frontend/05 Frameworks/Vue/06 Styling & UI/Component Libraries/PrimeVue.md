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

# PrimeVue

PrimeVue — большая библиотека компонентов (90+) без навязанного дизайна: внешний вид задаётся пресетом темы из дизайн-токенов, а при желании стили убираются полностью и вы стилизуете компоненты сами. Это самый «гибкий» вариант среди готовых дизайн-систем Vue.

> [!info] Актуально на декабрь 2026: PrimeVue 5.0.6, пресеты `@primeuix/themes` 3.1.1, Tailwind CSS 4.3.5, `tailwindcss-primeui` 0.6.1.

> [!warning] Лицензия. С версии 5 PrimeVue выходит под брендом PrimeUI с двойным лицензированием. Community-лицензия бесплатна для организаций с выручкой менее $1M, менее 5 разработчиков, менее 10 сотрудников и менее $3M венчурных инвестиций; остальным нужна коммерческая лицензия. Компоненты Chart и Editor переведены в платный PrimeUI PRO.

## Что нового в v5

| Изменение | Детали |
|---|---|
| PRO Suite | Scheduler, Charts, Text Editor, Task Board; DataGrid, Gantt, Diagram, PDF Viewer — в планах |
| Новые компоненты | CommandMenu, Compare, Gallery, InputTags, InputPassword, InputColor, Sidebar, ScrollArea |
| Переработаны | Carousel (compound API), Menu (многоуровневое), Toast (анимации входа/выхода), InputMask стал директивой |
| Базовая типографика | 16px вместо 14px; для старых вёрсток в пресетах есть compat-вариант под 14px |
| Deprecated | MultiSelect → Select с `multiple`, Galleria/Image → Gallery, ColorPicker → InputColor, Password → InputPassword |

## Установка и тема

```bash
bun add primevue @primeuix/themes
```

```ts
// main.ts
import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import Aura from '@primeuix/themes/aura'
import App from './App.vue'

createApp(App)
  .use(PrimeVue, {
    theme: {
      preset: Aura,
      options: {
        prefix: 'p',                 // CSS-переменные вида --p-primary-color
        darkModeSelector: '.dark',   // 'system' — следовать prefers-color-scheme
        cssLayer: false,             // true → стили уходят в @layer primevue
        cssVariables: true,
      },
    },
    ripple: true,
  })
  .mount('#app')
```

Схема: две ветки PrimeVue — styled на дизайн-токенах и unstyled на pass-through, и чем каждая цепляется за Tailwind.

```mermaid
flowchart TD
  START["app.use PrimeVue"] --> MODE{"unstyled: true?"}
  MODE -->|"нет, styled"| PRESET["Пресет @primeuix/themes: Aura, Material, Lara, Nora"]
  PRESET --> TOK["Токены: primitive, semantic, component"]
  TOK --> CSSV["CSS-переменные --p-primary-color"]
  CSSV --> CMP["Button, Select, DataTable"]
  MODE -->|"да, unstyled"| PT["Стилей нет: разметка и поведение"]
  PT --> PTP["pt с классами по частям компонента"]
  PTP --> TWW["Tailwind-утилиты внутри pt"]
  CMP --> LAYER["cssLayer: true и @layer primevue"]
  CMP --> TWP["tailwindcss-primeui: утилиты из токенов"]
  LAYER --> BRAND["Свой бренд без !important"]
  TWW --> BRAND
  TWP --> BRAND
```

## Styled mode: дизайн-токены

Тема состоит из двух частей: **base** (правила с плейсхолдерами) и **preset** (значения токенов). Токены трёхуровневые:

Три уровня: **primitive** (палитра без контекста — `blue-500`), **semantic** (`primary.color`, `surface.0`) и **component** (`button.background`).

Свой бренд — это свой пресет, а не переопределение классов:

```ts
// theme/brand-preset.ts
import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

export const BrandPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#eef2ff',
      100: '#e0e7ff',
      500: '#6366f1',
      600: '#4f46e5',
      700: '#4338ca',
      950: '#1e1b4b',
    },
    colorScheme: {
      dark: {
        surface: {
          0: '#ffffff',
          800: '#1c1c22',
          900: '#0b0b0f',
          950: '#08080b',
        },
      },
    },
  },
})
```

```ts
app.use(PrimeVue, { theme: { preset: BrandPreset } })
```

Рантайм-изменения — через композаблы (`usePreset`, `updatePrimaryPalette`, `updateSurfacePalette`). Переопределять классы ради смены цвета — плохая практика: при обновлении пресета стили разъедутся.

## Unstyled mode и pass-through

Если дизайн-система своя, стили можно выключить целиком:

```ts
app.use(PrimeVue, { unstyled: true })
```

Остаётся поведение и разметка; стилизуете через `pt` (pass-through) — объект с классами по частям компонента:

```vue
<script setup lang="ts">
import Button from 'primevue/button'
</script>

<template>
  <Button
    :pt="{
      root: { class: 'inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700' },
    }"
  >
    Сохранить
  </Button>
</template>
```

В v5 пропсы `label`, `icon`, `iconPos`, `loading` у `Button` объявлены deprecated: содержимое кладётся в слот.

## Tailwind-режим

Два способа дружить с Tailwind:

1. **Tailwind вокруг styled-компонентов.** Ставится официальный плагин `tailwindcss-primeui`, который добавляет утилиты из токенов текущей темы.

```css
/* Tailwind 4 */
@import "tailwindcss";
@import "tailwindcss-primeui";
```

Утилиты берут значения из темы: `bg-surface-0`, `text-surface-700`, `border-surface`, `text-primary`, `text-muted-color`.

2. **Tailwind внутри компонентов.** `unstyled: true` + `pt` с утилитами — так устроен проект Volt, спин-офф PrimeVue на unstyled-режиме.

Варианты и брейкпоинты работают как обычно: `dark:sm:hover:bg-primary`.

## Формы

Базовый сценарий — `v-model` + собственные ошибки. Для декларативной валидации в PrimeVue есть отдельный слой PrimeVue Forms (`Form`, `FormField`, `useForm`) с резолверами под Zod, Yup, Valibot и другие схемы.

```vue
<script setup lang="ts">
import { reactive, ref } from 'vue'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'

const form = reactive({ email: '', password: '' })
const errors = ref<{ email?: string; password?: string }>({})

function validate() {
  errors.value = {
    email: /^[^@\s]+@[^@\s]+$/.test(form.email) ? undefined : 'Некорректный email',
    password: form.password.length >= 8 ? undefined : 'Минимум 8 символов',
  }
  return !errors.value.email && !errors.value.password
}

async function submit() {
  if (!validate()) return
  await api.login(form)
}
</script>

<template>
  <form class="flex w-80 flex-col gap-3" @submit.prevent="submit">
    <InputText v-model="form.email" placeholder="Email" :invalid="!!errors.email" />
    <small v-if="errors.email" class="text-red-600">{{ errors.email }}</small>

    <InputText v-model="form.password" type="password" placeholder="Пароль" :invalid="!!errors.password" />
    <small v-if="errors.password" class="text-red-600">{{ errors.password }}</small>

    <Button type="submit">Войти</Button>
  </form>
</template>
```

## Таблицы

`DataTable` — главный компонент библиотеки: сортировка, фильтры, пагинация, выбор строк, раскрытие, виртуальный скролл и ленивый режим для серверной пагинации.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'

interface Project { id: number; name: string; score: number }

const rows = ref<Project[]>([
  { id: 1, name: 'Альфа', score: 92 },
  { id: 2, name: 'Бета', score: 78 },
])

const selected = ref<Project | null>(null)
</script>

<template>
  <DataTable
    v-model:selection="selected"
    :value="rows"
    data-key="id"
    selection-mode="single"
    paginator
    :rows="10"
    removable-sort
  >
    <Column field="name" header="Имя" sortable />
    <Column field="score" header="Баллы" sortable />
  </DataTable>
</template>
```

Для больших наборов данных включайте `lazy` и грузите страницы с сервера: клиентская сортировка на 10 000 строк убивает UX.

## Размер бандла

- Импорт по компонентам: `import Button from 'primevue/button'` — в бандл попадёт только нужное.
- Авто-импорт: `unplugin-vue-components` + `PrimeVueResolver` из `@primevue/auto-import-resolver`.
- Стили — пресет токенов (один набор CSS-переменных на приложение).
- `cssLayer: true` раскладывает стили в `@layer primevue`: ваши правила и Tailwind выигрывают без `!important`.

## i18n и RTL

```ts
app.use(PrimeVue, {
  locale: {
    accept: 'Да',
    reject: 'Нет',
    cancel: 'Отмена',
    today: 'Сегодня',
    // полный список ключей — в документации по локализации
  },
  rtl: true, // направление справа налево для всех компонентов
})
```

Локаль меняется на лету: `PrimeVue.config.locale = {...}`. Для RTL-языков (`ar`, `he`) включайте `rtl: true` — компоненты используют логические CSS-свойства.

## Когда брать

- Нужны сложные компоненты: DataTable, TreeTable, OrganizationChart, FileUpload.
- Дизайн свой, но писать всё с нуля не хочется.

Не брать, если нужен Material Design ([[Vuetify]]) или если лицензия Community не подходит.

## Связанное

- [[Component Libraries]]
- [[Vuetify]]
- [[Element Plus & Naive UI]]
- [[Tailwind CSS & UnoCSS]]
- [[Forms & Validation (VeeValidate, FormKit, Zod)]]
