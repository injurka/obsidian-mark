---
type: hub
tags:
  - vue/core
  - vue/core/components
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Components
---

# Components (Vue)

Компонент — единица переиспользования в Vue: SFC-файл с `<script setup>`, шаблоном и стилями, у которого есть объявленный контракт (props, события, слоты) и собственный жизненный цикл. Раздел собирает всё, что относится к «внешнему API» компонента и к его встраиванию в дерево: как передать данные, как получить ответ, как пробросить разметку и как управлять встроенными обёртками.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode — без Options API и `getCurrentInstance()`).

## 🧱 Скелет компонента

```vue
<!-- components/InfoCard.vue -->
<script setup lang="ts">
interface Props {
  title: string
  compact?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <section class="card" :class="{ 'card--compact': props.compact }">
    <h2>{{ props.title }}</h2>
    <slot />
    <button type="button" @click="emit('confirm')">OK</button>
  </section>
</template>
```

## 🧱 Контракт компонента

Основа: данные вниз, события вверх. Читать в этом порядке.

- [[Props & One-Way Data Flow]] — объявление, валидация, дефолты, реактивный деструктуринг (3.5+), readonly-природа, Boolean-кастинг, `$props`.
- [[Component Events & Emits]] — `defineEmits`, named tuple, валидация payload, kebab-case в шаблоне, события против props-колбэков.
- [[Component v-model]] — `defineModel()` (3.4+, стабильно), аргументы `v-model:title`, несколько моделей, модификаторы через `set`.
- [[Fallthrough Attributes & $attrs]] — наследование атрибутов, `inheritAttrs: false`, `useAttrs()`, слияние `class`/`style`, несколько корней.

## 🧩 Композиция и вложенность

- [[Slots & Scoped Slots]] — передача разметки, именованные и scoped-слоты, проброс слотов через `$slots`.
- [[Provide & Inject]] — передача зависимости через уровни дерева без «prop drilling».
- [[Renderless Components]] — компонент без собственной разметки: логика наружу через слот.

## 🧰 Встроенные и служебные компоненты

- [[Dynamic Components]] — `<component :is>`, строка против объекта, `shallowRef` для определений, табы без потери состояния.
- [[KeepAlive]] — кэш инстансов, `include`/`exclude`/`max`, `onActivated`/`onDeactivated`, память и утечки.
- [[Teleport (Components)]] — `to`/`disabled`/`defer` (3.5+), несколько телепортов, SSR-ограничения, модалки.
- [[defineAsyncComponent]] — ленивая загрузка, `Suspense`, обработка ошибок и таймаутов.
- [[defineComponent]] — типизированная обёртка для Options API и не-SFC компонентов.

## 🧭 Порядок чтения

1. [[Props & One-Way Data Flow]] → [[Component Events & Emits]] — базовый контракт «вниз/вверх».
2. [[Component v-model]] — когда нужна двусторонняя привязка легально.
3. [[Fallthrough Attributes & $attrs]] — когда компонент оборачивает чужой элемент.
4. [[Slots & Scoped Slots]] и [[Provide & Inject]] — композиция и передача контекста.
5. [[Dynamic Components]] + [[KeepAlive]] + [[Teleport (Components)]] — рантайм-переключения и оверлеи.
6. [[defineAsyncComponent]] — код-сплиттинг на уровне компонента.

## 🎯 Быстрый выбор по задаче

| Задача | Заметка |
|---|---|
| Передать данные вниз | [[Props & One-Way Data Flow]] |
| Сообщить о действии наверх | [[Component Events & Emits]] |
| Двусторонняя привязка к форме | [[Component v-model]] |
| Пробросить `class`, `id`, `aria-*`, `@click` | [[Fallthrough Attributes & $attrs]] |
| Передать разметку внутрь | [[Slots & Scoped Slots]] |
| Отдать контекст на глубину дерева | [[Provide & Inject]] |
| Переключать экраны в рантайме | [[Dynamic Components]] |
| Сохранить состояние вкладки | [[KeepAlive]] |
| Модалка или тултип вне DOM-контекста | [[Teleport (Components)]] |
| Ленивая загрузка куска UI | [[defineAsyncComponent]] |

## 🔗 Макросы, на которые опирается раздел

- [[defineProps (Destructure & Defaults)]] — детали типизации и дефолтов props.
- [[defineEmits]] — типизация событий.
- [[defineModel]] — API модели и режимы компиляции.
- [[defineExpose]] и [[Component Refs & defineExpose]] — публичный API инстанса для шаблонных рефов.
- [[defineOptions]] — `inheritAttrs`, `name`, кастомные опции.

## Связанное

- [[SFC]] — структура однофайловых компонентов и `script setup`.
- [[Lifecycle Hooks]] — когда компонент создаётся, монтируется и умирает.
- [[Render Function]] — что происходит между шаблоном и DOM.
- [[Reactivity vs Virtual DOM Lifecycle]] — связь реактивности и обновлений компонента.
- [[Compound Components (Vue)]] — паттерны сборки составных компонентов.
