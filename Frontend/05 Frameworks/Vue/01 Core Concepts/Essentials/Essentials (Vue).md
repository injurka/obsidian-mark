---
type: hub
tags:
  - vue/core
  - vue/core/essentials
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Essentials
---

# Essentials (Vue)

Базовый слой Vue: как шаблон превращается в DOM, как управлять потоком вывода, списками, событиями, формами и стилями. Здесь нет реактивности «под капотом» и архитектуры приложения — только то, что нужно каждый день при написании компонентов.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

Схема: подразделы Essentials и что в каждом — карта базового слоя.

```mermaid
flowchart TD
  A["<b>Основа</b><br/>v-if/v-show · v-for/key · v-on · v-model · class/style"]
  B["<b>API Styles</b><br/>Composition API · Options API · setup()"]
  C["<b>Директивы</b><br/>встроенные · кастомные · приоритеты"]
  D["<b>Жизненный цикл и рендер</b><br/>хуки · SSR · ref/reactive · computed/watch · h()"]
  E["<b>Наследие</b><br/>Mixins · Filters · миграция на Vue 3"]
  A --> B --> C --> D --> E
```

## 🧱 Ядро раздела

- [[Conditional Rendering]] — `v-if` / `v-else-if` / `v-else`, `v-show`, стоимость рендера против стоимости переключения, `key` для принудительного пересоздания.
- [[List Rendering & key]] — `v-for` по массивам, объектам и числам, identity vs индекс, мутации против замены, фильтрация через `computed`, большие списки.
- [[Event Handling]] — `v-on`, inline против метода, `$event`, модификаторы `.stop` / `.prevent` / `.self` / `.once` / `.passive` / `.exact`, типизация в TS.
- [[Form Input Bindings & v-model]] — text, checkbox, radio, select, `.lazy` / `.number` / `.trim`, `defineModel`, форма с валидацией.
- [[Class & Style Bindings]] — объект, массив и строка в `:class`, `:style`, CSS-переменные, computed-классы, почему не склеивать строки вручную.

## 🧩 API Styles

Два способа описывать логику компонента и точка их пересечения.

- [[API Styles]] — индекс подраздела и сравнение подходов.
- [[Composition API (Modern)]] — `setup`, композаблы, `ref`/`reactive`; основной стиль с Vue 3.
- [[Options API (Classic)]] — `data` / `methods` / `computed`, исторический стиль, всё ещё валиден.
- [[setup() function]] — точка входа Composition API в объекте опций, `props`/`context`, когда нужен вместо `<script setup>`.

## 🎯 Директивы

- [[Directives]] — индекс: встроенные, кастомные, приоритеты.
- [[Built-in Directives]] — справочник `v-text`, `v-html`, `v-if`, `v-for`, `v-on`, `v-model`, `v-slot`.
- [[Custom Directives]] — хуки `mounted` / `updated` / `unmounted`, работа с DOM напрямую.
- [[Directive Priority]] — почему `v-if` выше `v-for` и как это ломает шаблоны.
- [[Arguments & Modifiers]] — `v-bind:arg.mod`, динамические аргументы, `.prop` / `.camel`, `.sync` как наследие Vue 2.

## 🔁 Жизненный цикл

- [[Lifecycle Hooks]] — обзор фаз: создание, монтирование, обновление, размонтирование.
- [[Composition API Hooks]] — `onMounted`, `onUpdated`, `onUnmounted` и их размещение в `setup`.
- [[Options API Hooks]] — `created`, `mounted`, `beforeDestroy`/`beforeUnmount` в опциях.
- [[Server-Side Lifecycle (SSR)]] — чего не бывает на сервере и как это учитывать.

## ⚡ Реактивность и рендер

- [[Reactivity System]] — `ref`, `reactive`, `computed`, `watch`, эффекты.
- [[computed]] — кеширование производных значений, отличие от метода.
- [[ref & shallowRef]] — когда глубокая реактивность не нужна.
- [[watch]] — явные источники, `deep`, `immediate`, `flush`.
- [[Render Function]] — ручной рендер без шаблона.
- [[h() function]] — создание VNode вручную.
- [[VNodes & Template Compilation]] — что компилятор делает с шаблоном.

## 🗄 Наследие

- [[Mixins & Filters]] — механики Vue 2, заменённые композаблами и методами; полезно для чтения старого кода.
- [[Vue 2 to Vue 3 Migration]] — что и на что менять при переезде.

## Связанное

[[Core Concepts]] · [[Components (Vue)]] · [[SFC]] · [[Template Syntax & Data Binding]] · [[Vue Application & createApp]]
