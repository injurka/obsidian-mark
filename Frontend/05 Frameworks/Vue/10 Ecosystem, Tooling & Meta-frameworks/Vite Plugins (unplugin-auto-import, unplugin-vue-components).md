---
type: note
tags:
  - vue/ecosystem
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vite Plugins (unplugin-auto-import, unplugin-vue-components)

Базовый набор плагинов Vue-проекта — три слоя: официальные плагины (`@vitejs/plugin-vue`, `plugin-vue-jsx`), «магия» на unplugin (автоимпорты API и автоподключение компонентов) и devtools. Всё это Rolldown-плагины, поэтому работает и в чистых Rolldown-сборках.

> [!info] Актуально на декабрь 2026: `@vitejs/plugin-vue` 6.1.1, `@vitejs/plugin-vue-jsx` 5.1.7, `unplugin-auto-import` 21.1.0, `unplugin-vue-components` 32.1.0, `vite-plugin-vue-devtools` 8.2.1 (Vite 8.4.2).

Схема: слои плагинов — компиляция SFC, автоимпорты API, автоподключение компонентов и резолверы UI-библиотек.

```mermaid
flowchart TD
  SFC["шаблон SFC с компонентом UserCard"] --> VUE["@vitejs/plugin-vue: компиляция SFC"]
  TSX["файлы .jsx и .tsx"] --> VJSX["@vitejs/plugin-vue-jsx: Babel"]
  VUE --> S1["script setup: макросы и propsDestructure"]
  VUE --> S2["шаблон: render-функция"]
  VUE --> S3["style scoped: переписанные селекторы"]
  S1 --> AUTO["unplugin-auto-import: ref, computed, useRouter"]
  S2 --> COMP["unplugin-vue-components: незнакомый тег"]
  COMP --> DIRS["dirs: src/components, deep"]
  COMP --> RES["resolvers: Element Plus, PrimeVue, Naive UI, Icons"]
  DIRS --> D1["components.d.ts"]
  RES --> D1
  AUTO --> D2["auto-imports.d.ts"]
  D1 --> IDE["IDE и vue-tsc: типы компонентов"]
  D2 --> IDE
  DEV["vite-plugin-vue-devtools"] --> PANEL["панель на dev-странице"]
```

## @vitejs/plugin-vue 6

Компилирует `.vue`: шаблон → render-функция, `<style scoped>` → переписанные селекторы, `<script setup>` → `setup()` с макросами, плюс HMR на уровне SFC. Без него Vue в Vite не собирается вообще.

```ts
import vue from '@vitejs/plugin-vue'

vue({
  include: [/\.vue$/, /\.md$/],        // .md — если используешь Markdown-компоненты
  template: {
    compilerOptions: { isCustomElement: (tag) => tag.startsWith('x-') },
    transformAssetUrls: { img: ['src', 'data-src'] },
  },
  script: {
    // reactive props destructure компилируется в обращения к props
    propsDestructure: true,
  },
})
```

`script.propsDestructure` — переключатель компиляции деструктуринга props: с Vue 3.5 реактивный деструктуринг стабилен, поэтому опция нужна только для явного контроля.

## @vitejs/plugin-vue-jsx 5

Трансформирует `.jsx/.tsx` и `<script lang="tsx">` в SFC через Babel (`@vue/babel-plugin-jsx`). Нужен, только если пишешь render-функции или компоненты в TSX.

```ts
import vueJsx from '@vitejs/plugin-vue-jsx'

// include/exclude — как у plugin-vue; свои babel-плагины — через babelPlugins
vueJsx({ include: [/\.tsx$/, /\.jsx$/] })
```

Порядок: `vue()` первым, `vueJsx()` после — так в шаблоне `create-vue`. Для TSX нужен `jsx: "preserve"` и `jsxImportSource: "vue"` в `tsconfig.json`.

## unplugin-auto-import 21

Автоматически подставляет импорты `ref`, `computed`, `watch`, `useRouter`, `defineStore` и т.п. — по тому же принципу, что автоимпорты в Nuxt.

```ts
import AutoImport from 'unplugin-auto-import/vite'

AutoImport({
  imports: ['vue', 'vue-router', 'pinia', 'vue-i18n'],
  dirs: ['src/composables', 'src/stores'],   // свои файлы — тоже в автоимпорт
  dts: 'src/auto-imports.d.ts',              // типы для IDE и vue-tsc
  vueTemplate: true,                          // подсказки и в шаблоне
})
```

| Опция | Зачем |
|---|---|
| `imports` | пресеты (`'vue'`, `'vue-router'`, `'pinia'`) или объект `{ имя: 'источник' }` |
| `dirs` | папки, экспорты которых тоже импортируются сами |
| `dts` | путь к `.d.ts`; **без него не работает типизация** |
| `vueTemplate` | активирует автоподстановку в выражениях шаблона |
| `eslintrc` | генерация JSON-глобалов для **старого** `.eslintrc`; в плоском конфиге заводят `globals` вручную |

> [!warning] `dts` держи в git и коммить: без него CI-проверка `vue-tsc` падает на `Cannot find name 'ref'`, а разница «локально работает» объясняется тем, что файл сгенерировался в dev-сессии.

## unplugin-vue-components 32

Автоподключение компонентов: `<UserCard />` в шаблоне → `import UserCard from './components/UserCard.vue'`. Резолверы добавляют UI-библиотеки с on-demand стилями.

```ts
import Components from 'unplugin-vue-components/vite'
import {
  ElementPlusResolver,
  PrimeVueResolver,
  NaiveUiResolver,
  IconsResolver,
} from 'unplugin-vue-components/resolvers'

Components({
  dirs: ['src/components'],
  extensions: ['vue'],
  deep: true,                                  // вложенные папки
  dts: 'src/components.d.ts',
  directives: true,                            // v-loading и подобные из библиотек
  resolvers: [
    ElementPlusResolver({ importStyle: 'sass' }),
    PrimeVueResolver(),
    NaiveUiResolver(),
    IconsResolver({ prefix: 'Icon' }),          // <IconHome /> из unplugin-icons
  ],
})
```

Резолверы есть почти для всех популярных библиотек: Element Plus, PrimeVue, Naive UI, Vuetify, Reka UI, Ant Design Vue, Headless UI, `unplugin-icons`. Если библиотека не покрыта — пишется свой: функция возвращает `{ name, from, sideEffects? }` или `undefined`.

## vite-plugin-vue-devtools 8

Встраивает Vue DevTools в страницу: компоненты, сторы Pinia, роуты, таймлайн. Ставится только в dev.

```ts
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig({
  plugins: [vue(), vueDevTools({ launchEditor: 'webstorm' })],
})
```

## Плюсы и минусы «магии»

| Плюс | Минус |
|---|---|
| Нет простыни импортов в каждом SFC | Неявные зависимости: новичок не знает, откуда `ref` |
| Компонент появился в папке — сразу доступен в шаблоне | Конфликт имён: два `Button.vue` → один молча перекроет другой |
| Быстрый рефакторинг и перенос файлов | Без `dts` IDE и CI слепнут |
| Меньше boilerplate в маленьких командах | В библиотеках и UI-китах — прямой запрет: ломает дерево зависимостей потребителя |

Правило: автоимпорты — для прикладного кода в `apps/`, но не в публикуемых пакетах.

## Порядок плагинов

Порядок задаётся местом в массиве и полем `enforce: 'pre' | 'post'` (`pre` — раньше встроенных, `post` — позже).

1. `vue()` — первым: всё, что ждёт готовый SFC-модуль, должно идти после.
2. `vueJsx()` — сразу за ним.
3. `AutoImport` / `Components` — работают с `?vue&type=script` и виртуальными модулями, порядок не критичен.
4. `vueDevTools()` — последним.
5. Свои плагины, правящие исходник (`enforce: 'pre'`), — до `vue()`; правящие результат — `enforce: 'post'`.

Пример целиком:

```ts
// vite.config.ts
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig({
  plugins: [
    vue(),
    AutoImport({
      imports: ['vue', 'vue-router', 'pinia'],
      dirs: ['src/composables'],
      dts: 'src/auto-imports.d.ts',
      vueTemplate: true,
    }),
    Components({
      dirs: ['src/components'],
      dts: 'src/components.d.ts',
      resolvers: [ElementPlusResolver()],
    }),
    vueDevTools(),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
```

## Связанное

[[Vite & Rolldown]]
[[TypeScript with Vue]]
[[ESLint (eslint-plugin-vue) & Prettier]]
[[Component Libraries]]
[[Vue DevTools (Standalone & Vite Plugin)]]
