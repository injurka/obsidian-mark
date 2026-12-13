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

# Element Plus & Naive UI

Две библиотеки, которые выбирают, когда не нужен ни Material Design, ни Tailwind: Element Plus — наследник Element UI с огромной экосистемой admin-шаблонов и популярностью в Китае, Naive UI — TypeScript-first библиотека с темизацией без единого CSS-файла и честным tree-shaking.

> [!info] Актуально на декабрь 2026: Element Plus 2.14.9, Naive UI 2.45.3. Обе — Vue 3, MIT.

## Element Plus

Форк Element UI под Vue 3: консервативный «корпоративный» вид, много компонентов для таблиц и форм, тонны готовых админ-шаблонов.

### Установка и импорт по компонентам

```bash
bun add element-plus
```

```ts
// vite.config.ts — on-demand: компоненты и их стили подключаются по использованию
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

export default defineConfig({
  plugins: [
    vue(),
    Components({ resolvers: [ElementPlusResolver()] }),
  ],
})
```

Полный импорт (`app.use(ElementPlus)`) проще, но тянет весь набор.

### Формы

`el-form` + `rules` + `FormInstance` — самая используемая часть библиотеки.

```vue
<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'

const formRef = ref<FormInstance>()
const form = reactive({ email: '', password: '' })

const rules: FormRules<typeof form> = {
  email: [
    { required: true, message: 'Укажите email', trigger: 'blur' },
    { type: 'email', message: 'Некорректный email', trigger: ['blur', 'change'] },
  ],
  password: [
    { required: true, message: 'Укажите пароль', trigger: 'blur' },
    { min: 8, message: 'Минимум 8 символов', trigger: 'blur' },
  ],
}

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  await api.login(form)
}
</script>

<template>
  <el-form ref="formRef" :model="form" :rules="rules" label-width="96px" @submit.prevent="submit">
    <el-form-item label="Email" prop="email">
      <el-input v-model="form.email" />
    </el-form-item>

    <el-form-item label="Пароль" prop="password">
      <el-input v-model="form.password" type="password" show-password />
    </el-form-item>

    <el-form-item>
      <el-button type="primary" native-type="submit">Войти</el-button>
    </el-form-item>
  </el-form>
</template>
```

### Таблицы

```vue
<template>
  <!-- обычная таблица: фиксированные колонки, сортировка, скролл по height -->
  <el-table :data="rows" stripe border height="420">
    <el-table-column prop="name" label="Имя" sortable />
    <el-table-column prop="score" label="Баллы" align="right" />
    <el-table-column prop="status" label="Статус" width="120" />
  </el-table>
</template>
```

Для десятков тысяч строк есть `el-table-v2` — виртуализированная таблица с другим API (колонки описываются объектами, а не дочерними компонентами).

### i18n и тёмная тема

```ts
// локаль
import ru from 'element-plus/es/locale/lang/ru'
// тёмная тема: класс dark на <html> + файл переменных
import 'element-plus/theme-chalk/dark/css-vars.css'
```

```vue
<template>
  <el-config-provider :locale="ru">
    <router-view />
  </el-config-provider>
</template>
```

Темизация — через CSS-переменные (`--el-color-primary`), которые переопределяются в своём CSS после стилей библиотеки. Для сборки из SASS используется `@forward 'element-plus/theme-chalk/src/common/var.scss' with (...)`.

## Naive UI

Библиотека, написанная на TypeScript «изнутри»: пропсы, слоты и темы типизированы, стили компонентов инжектируются в рантайме — CSS-файлов нет, поэтому tree-shaking работает без плагинов.

### Установка

```bash
bun add naive-ui
```

CSS импортировать не нужно — только провайдер в корне:

```vue
<!-- App.vue -->
<script setup lang="ts">
import {
  NConfigProvider,
  NGlobalStyle,
  NMessageProvider,
  darkTheme,
  type GlobalThemeOverrides,
} from 'naive-ui'
import { ref } from 'vue'

const dark = ref(false)

// тема — типизированный объект, никаких CSS-файлов
const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#6366f1',
    primaryColorHover: '#4f46e5',
    borderRadius: '8px',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  Button: {
    textColorPrimary: '#ffffff',
  },
}
</script>

<template>
  <NConfigProvider :theme="dark ? darkTheme : null" :theme-overrides="themeOverrides">
    <NMessageProvider>
      <NGlobalStyle />
      <slot />
    </NMessageProvider>
  </NConfigProvider>
</template>
```

- `NGlobalStyle` синхронизирует стили `body` с темой; системную тему даёт `useOsTheme()`.
- `useMessage()` и `useDialog()` работают только внутри своих провайдеров (`NMessageProvider`, `NDialogProvider`).
- Переменные темы читаются через `useThemeVars()`.

### Формы

```vue
<script setup lang="ts">
import { NButton, NForm, NFormItem, NInput, type FormInst, type FormRules } from 'naive-ui'
import { ref } from 'vue'

const formRef = ref<FormInst | null>(null)
const model = ref({ email: '', password: '' })

const rules: FormRules = {
  email: { required: true, message: 'Укажите email', trigger: ['input', 'blur'] },
}

async function submit() {
  const ok = await formRef.value?.validate().then(() => true).catch(() => false)
  if (!ok) return
  await api.login(model.value)
}
</script>

<template>
  <NForm ref="formRef" :model="model" :rules="rules">
    <NFormItem label="Email" path="email">
      <NInput v-model:value="model.email" />
    </NFormItem>

    <NButton type="primary" @click="submit">Войти</NButton>
  </NForm>
</template>
```

### Таблицы

`n-data-table` типизирован по строкам: колонки — `DataTableColumns<T>`, ячейки рендерятся функцией `render`.

```ts
import type { DataTableColumns } from 'naive-ui'

interface Row {
  id: number
  name: string
  score: number
  status: 'ok' | 'fail'
}

const columns: DataTableColumns<Row> = [
  { title: 'Имя', key: 'name', sorter: 'default' },
  { title: 'Баллы', key: 'score', align: 'right' },
]
```

```vue
<template>
  <n-data-table :columns="columns" :data="rows" :pagination="{ pageSize: 10 }" />
</template>
```

Виртуализация — пропс `virtual-scroll`, отдельный компонент не нужен.

Схема: развилка выбора — от требований к дизайну и типам к одной из двух библиотек и общим проверкам перед стартом.

```mermaid
flowchart TD
  A["Новая админка на Vue"] --> B{"Дизайн задан извне?"}
  B -->|"да, Material Design"| V["Vuetify"]
  B -->|"нет, вид свой"| C{"Нужны готовые admin-шаблоны?"}
  C -->|"да"| E["Element Plus: el-form, el-table"]
  C -->|"нет"| D{"Тема задаётся из JS?"}
  D -->|"да, CSS-файлы не нужны"| N["Naive UI: themeOverrides, n-data-table"]
  D -->|"нет"| F{"Tailwind уже в проекте?"}
  F -->|"да"| T["Nuxt UI или shadcn-vue"]
  F -->|"нет"| E
  E --> G["Проверить SSR-модуль, i18n и размер бандла"]
  N --> G
```

## Сравнение

| Критерий | Element Plus 2.14 | Naive UI 2.45 |
|---|---|---|
| Происхождение | форк Element UI, китайская экосистема | самостоятельная библиотека |
| Темизация | CSS-переменные + SASS | типизированный объект `GlobalThemeOverrides` |
| CSS-файлы | обязательны | нет, стили инжектируются |
| TypeScript | типы есть, но частично | TS-first, строгие дженерики |
| Таблицы | `el-table`, `el-table-v2` (виртуализация) | `n-data-table` с `virtual-scroll` |
| Формы | `el-form` + `rules`, асинхронные валидаторы | `n-form` + `rules`, typed `FormRules` |
| i18n / тёмная тема | `ElConfigProvider :locale`, класс `dark` + `css-vars.css` | провайдер + `darkTheme` / `useOsTheme()` |
| Экосистема | огромное число admin-шаблонов и статей (в основном на китайском) | меньше шаблонов, качественная документация |
| Когда брать | нужен «стандартный» админский вид и готовые шаблоны | нужен строгий TS и своя тема без CSS-файлов |

## Когда что

- **Element Plus** — команда знает Element UI, нужны готовые шаблоны дашбордов и скорость: `el-table` с фильтрами и пагинацией собирается за вечер.
- **Naive UI** — проект на строгом TypeScript, тема переопределяется из JS (например, из настроек пользователя), не хочется тащить глобальный CSS библиотеки.
- Обе проигрывают [[Nuxt UI (Tailwind-based)]] с Tailwind и [[Reka UI (formerly Radix Vue)]] — в контроле над разметкой.

## Связанное

- [[Component Libraries]]
- [[PrimeVue]]
- [[Vuetify]]
- [[Forms & Validation (VeeValidate, FormKit, Zod)]]
- [[Internationalization (vue-i18n)]]
