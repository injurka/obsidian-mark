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

# Vuetify

Vuetify — самая большая Vue-библиотека, реализующая Material Design. С версии 4 это полноценный Material Design 3: типографика, elevation, грид и палитра приведены к спецификации, а стили разложены по CSS-слоям, чтобы не воевать с утилитарными фреймворками.

> [!info] Актуально на декабрь 2026: Vuetify 4.4.0. Версия 4.0.0 («Revisionist») вышла 23 февраля 2026; `vite-plugin-vuetify` 2.1.3.

## Что даёт версия 4

| Возможность | Что это значит на практике |
|---|---|
| CSS Layers | стили Vuetify в `@layer`, ваш CSS и Tailwind выигрывают без `!important` |
| MD3 Typography & Elevation | шкала `text-display-*`…`text-label-*`, уровни `elevation-*` по Material 3 |
| Обновлённый грид | переписан на flexbox, корректный RTL, меньше CSS на выходе |
| Unstyled foundations | внутренняя архитектура под будущие полностью unstyled-компоненты |
| Vuetify0 | headless-слой композаблов (`createDataTable`, `createNested`, …), на него постепенно переезжает сама библиотека |
| CLI 1.0 | `create-vuetify` со шаблонами, включая пресеты Tailwind и UnoCSS |

Миграция с 3.x намеренно минимальная: каждое ломающее изменение можно откатить отдельным сниппетом и переносить визуальные правки постепенно.

## Установка

```bash
bun add vuetify@^4 @mdi/font
bun add -D vite-plugin-vuetify
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true })],
})
```

```ts
// main.ts
import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createApp } from 'vue'
import { createVuetify } from 'vuetify'
import App from './App.vue'

const vuetify = createVuetify()

createApp(App).use(vuetify).mount('#app')
```

С `autoImport: true` компоненты и директивы подставляются по использованию. Без плагина их импортируют вручную (`vuetify/components`, `vuetify/directives`), но тогда в бандл попадёт всё.

## Грид

12 колонок, mobile-first. Брейкпоинты: `xs` < 600, `sm` ≥ 600, `md` ≥ 960, `lg` ≥ 1280, `xl` ≥ 1920, `xxl` ≥ 2560 px.

```vue
<template>
  <v-container>
    <v-row>
      <v-col cols="12" md="8">
        <v-card>Основное</v-card>
      </v-col>

      <v-col cols="12" md="4">
        <v-card>Боковая панель</v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
```

- `v-container` — центрированный контейнер с максимальной шириной; `fluid` — на всю ширину.
- `v-row` умеет `align` и `justify` (`align="center"`, `justify="space-between"`).
- `v-col` принимает `offset="2"`, `order="last"`, `align-self="end"`.
- `v-spacer` раздвигает элементы внутри flex-контейнера.

## Утилиты

| Класс | Что делает | Аналог в Tailwind |
|---|---|---|
| `pa-4`, `mt-2`, `ga-4` | отступы и gap по шкале 4px | `p-4`, `mt-2`, `gap-4` |
| `text-h5`, `text-body-2` | MD3-типографика | `text-2xl`, `text-sm` |
| `bg-primary`, `text-error` | цвета из темы | `bg-indigo-600`, `text-red-600` |
| `d-flex`, `d-none`, `d-md-block` | display и адаптив | `flex`, `hidden`, `md:block` |
| `elevation-2` | тень MD3 | `shadow-md` |
| `rounded-lg` | радиус | `rounded-lg` |
| `font-weight-bold` | насыщенность | `font-bold` |

Утилиты глобальные и не скоупятся компонентом — учитывайте это при вложении карточек.

Схема: путь темы от `createVuetify` до CSS-переменных, которые читают компоненты и утилиты.

```mermaid
flowchart TD
  CFG["createVuetify: theme.themes"] --> LIGHT["Тема light: primary, surface, background"]
  CFG --> DARK["Тема dark: dark true и своя палитра"]
  LIGHT --> DEF{"defaultTheme"}
  DARK --> DEF
  DEF -->|"light или dark"| VARS["CSS-переменные --v-theme-primary"]
  DEF -->|"system"| SYS["prefers-color-scheme"]
  SYS --> VARS
  VARS --> CMP["v-btn, v-card, v-data-table берут цвет из темы"]
  CMP --> UTIL["Утилиты: bg-primary, text-error, elevation-2"]
  PROV["v-theme-provider для поддерева"] --> CMP
  VARS --> MICRO["theme.scope и stylesheetId для микрофронтенда"]
```

## Темы

```ts
// plugins/vuetify.ts
import { createVuetify } from 'vuetify'

export default createVuetify({
  theme: {
    defaultTheme: 'light', // 'light' | 'dark' | 'system'
    themes: {
      light: {
        dark: false,
        colors: {
          primary: '#4f46e5',
          'on-primary': '#ffffff',
          secondary: '#0ea5e9',
          surface: '#ffffff',
          background: '#f7f7fa',
          error: '#dc2626',
        },
      },
      dark: {
        dark: true,
        colors: {
          primary: '#818cf8',
          surface: '#111114',
          background: '#0b0b0f',
          error: '#f87171',
        },
      },
    },
  },
})
```

```vue
<script setup lang="ts">
import { useTheme } from 'vuetify'

const theme = useTheme()

// change — конкретная тема, toggle — между двумя, cycle — по списку
theme.toggle()
</script>

<template>
  <v-btn @click="theme.change('dark')">Тёмная</v-btn>
</template>
```

- `v-theme-provider theme="dark"` включает тему для поддерева; любой компонент с пропсом `theme="dark"` делает то же для себя и детей.
- Для микрофронтендов есть `theme.stylesheetId` (уникальный id таблицы стилей) и `theme.scope` (селектор, к которому привязываются стили вместо `:root`) — см. [[Micro-frontends with Vue]].
- Токены темы доступны в CSS как переменные (`--v-theme-primary`) — удобно для своих компонентов.

## SSR

Vue не умеет автоматически определять серверный рендер, поэтому Vuetify требует явного флага:

```ts
const vuetify = createVuetify({
  ssr: true, // без этого классы темы не попадут в серверный HTML
})
```

В Nuxt два пути: ручной плагин с `build.transpile: ['vuetify']` и `transformAssetUrls` (нужен для `v-img` с относительными путями) или модуль `vuetify-nuxt-module`, который настраивает всё сам. См. [[Server-Side Rendering (SSR)]].

## Размер бандла

- `vite-plugin-vuetify` с `autoImport: true` вырезает неиспользованные компоненты; без него `vuetify/components` тянет весь набор.
- `vuetify/styles` — глобальный CSS (reset и утилиты) без стилей компонентов; стили компонентов инжектируются по мере использования.
- Если нужна своя палитра на этапе сборки, подключается SASS-конфиг (`styles.configFile`) вместо `vuetify/styles`.
- Иконки: `@mdi/font` — это шрифт на несколько сотен килобайт. Альтернатива — `@mdi/js` с `mdi-svg` (только используемые иконки) или набор иконок для UnoCSS.

## i18n и доступность

```ts
import { createVuetify } from 'vuetify'
import { ru, en } from 'vuetify/locale'

const vuetify = createVuetify({
  locale: { locale: 'ru', fallback: 'en', messages: { ru, en } },
})
```

Для поддерева локаль переопределяется `<v-locale-provider locale="en">`.

Доступность: компоненты несут ARIA-роли (`v-app-bar` — `header`, `v-main` — `main`, `v-navigation-drawer` — `navigation`), клавиатурная навигация есть в меню, диалогах и таблицах. Проверять всё равно нужно: автотесты a11y обязательны, см. [[Accessibility (a11y) & vue-a11y]].

## Когда выбирать

| Ситуация | Вердикт |
|---|---|
| Дизайн-требование — Material Design | брать |
| Крупная админка/дашборд, нужен готовый каркас (layout, app-bar, drawer) | брать |
| Нужны готовые data-таблицы с фильтрами и пагинацией | брать |
| Дизайн свой, Tailwind уже есть | скорее нет: CSS Layers помогут, но стилей библиотеки много |
| Лёгкий лендинг на 5 компонентов | нет: библиотека тяжёлая, берите headless или Tailwind |
| Нужна максимальная кастомизация каждой детали | нет, смотрите [[Reka UI (formerly Radix Vue)]] |

## Пример: страница списка

```vue
<script setup lang="ts">
import { ref } from 'vue'

interface Project {
  id: number
  name: string
  status: 'ok' | 'fail'
  score: number
}

const rows = ref<Project[]>([
  { id: 1, name: 'Альфа', status: 'ok', score: 92 },
  { id: 2, name: 'Бета', status: 'fail', score: 61 },
])

const headers = [
  { title: 'Имя', key: 'name' },
  { title: 'Статус', key: 'status' },
  { title: 'Баллы', key: 'score', align: 'end' as const },
]
</script>

<template>
  <v-container>
    <v-row align="center" class="mb-4">
      <v-col cols="12" md="8">
        <h1 class="text-h5">Проекты</h1>
      </v-col>
      <v-col cols="12" md="4" class="d-flex justify-end">
        <v-btn color="primary" prepend-icon="mdi-plus">Создать</v-btn>
      </v-col>
    </v-row>

    <v-data-table :headers="headers" :items="rows" item-value="id">
      <template #item.status="{ item }">
        <v-chip :color="item.status === 'ok' ? 'success' : 'error'" size="small">
          {{ item.status }}
        </v-chip>
      </template>
    </v-data-table>
  </v-container>
</template>
```

## Связанное

- [[Component Libraries]]
- [[PrimeVue]]
- [[Element Plus & Naive UI]]
- [[Server-Side Rendering (SSR)]]
- [[Accessibility (a11y) & vue-a11y]]
