---
type: hub
tags:
  - vue/core
  - vue/core/sfc
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# SFC (Single-File Components)

SFC — формат `*.vue`, в котором шаблон, логика и стили одного компонента лежат в одном файле. Это не «новый язык»: файл компилируется (`@vue/compiler-sfc`) в JavaScript-модуль, а блоки обрабатываются разными пайплайнами — шаблон в render-функцию, `<script setup>` в `setup()`, стили в CSS.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Анатомия файла

```vue
<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <button @click="count++">{{ count }}</button>
</template>

<style scoped>
button {
  padding: 8px 16px;
}
</style>
```

| Блок | Обязателен | Что делает |
|---|---|---|
| `<template>` | Да (кроме render-функций) | Шаблон, компилируется в render-функцию |
| `<script setup>` | Нет | Логика компонента, автоматический `return` |
| `<script>` | Нет | Побочные эффекты модуля, `export default`, `inheritAttrs` |
| `<style>` | Нет | CSS, `scoped`, `module`, `lang` |

Схема: блоки одного `.vue`-файла и стадии их сборки в JS-модуль и CSS.

```mermaid
flowchart TD
    F["Один файл App.vue"] --> T["template"]
    F --> S["script setup"]
    F --> P["обычный script"]
    F --> C["style scoped"]
    T --> T1["compileTemplate в render-функцию"]
    S --> S1["compileScript в setup"]
    P --> P1["опции и модульные экспорты"]
    C --> C1["scoped CSS rewrite"]
    T1 --> M["JS-модуль компонента"]
    S1 --> M
    P1 --> M
    C1 --> CSS["CSS-файл"]
    M --> B["бандлер Vite или webpack"]
    CSS --> B
```

## Зачем SFC

- **Колокация.** Разметка, состояние и стили компонента рядом — проще читать и удалять.
- **Скоуп стилей.** `<style scoped>` и CSS-модули без ручного БЭМ.
- **Компиляция.** Шаблон компилируется заранее, а не в браузере: static hoisting, patch flags, block tree.
- **Типизация.** `vue-tsc`/Volar видят шаблон и `<script setup>` как единое целое.
- **Кастомные блоки.** `<i18n>`, `<docs>`, `<route>` — расширения через плагины.

## Дети раздела

- [[script setup]] — рекомендуемый синтаксис: верхнеуровневые привязки доступны в шаблоне, компоненты импортируются как переменные, меньше boilerplate.
- [[Top-level await]] — `await` на верхнем уровне `<script setup>`: работает с `Suspense`, превращает компонент в асинхронный.
- [[Macros]] — макросы компилятора: `defineProps`, `defineEmits`, `defineExpose`, `defineOptions`, `defineModel`, `defineSlots`.
- [[SFC Style Blocks]] — `scoped`, `:deep()` / `:slotted()` / `:global()`, CSS-модули, `v-bind()` в CSS, препроцессоры, CSP.

## Два script-блока

`<script setup>` можно сочетать с обычным `<script>`: первый выполняется на каждый экземпляр, второй — один раз при импорте модуля. Это нужно для `inheritAttrs`, именованных экспортов и побочных эффектов уровня модуля.

```vue
<script lang="ts">
export default {
  inheritAttrs: false,
}
</script>

<script setup lang="ts">
defineProps<{ label: string }>()
</script>
```

> [!warning] Не дублируйте `export default` в `<script setup>` — компилятор сам его создаёт. Второй `<script>` допустим только без конфликтующих опций.

## Границы применимости

SFC требует сборщика (Vite, webpack, Rspack) или загрузчика. Без сборки Vue работает с in-DOM шаблонами (`template: '#app'`) или render-функциями, но теряет scoped-стили и предкомпиляцию. Для библиотек SFC — стандарт; для встраиваемых виджетов без сборки иногда используют `defineCustomElement` и обычный JS.

## Связанное

[[Core Concepts]] · [[Essentials (Vue)]] · [[Components (Vue)]] · [[Macros]] · [[Vue Language Tools (Volar)]]
