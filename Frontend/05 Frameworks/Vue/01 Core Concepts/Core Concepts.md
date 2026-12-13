---
type: hub
tags:
  - vue/core
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Core Concepts (Vue)

Ядро Vue: шаблон и его компиляция, директива как единица поведения, компонент как единица композиции, SFC как формат файла, жизненный цикл и планировщик обновлений. Раздел отвечает на вопрос «почему это работает именно так», а не только «какой синтаксис писать».

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

```text
01 Core Concepts/
├── Essentials/            базовый синтаксис и поведение
├── Components/            пропсы, события, слоты, встроенные компоненты
├── SFC/                   формат .vue, script setup, макросы, стили
├── Lifecycle Hooks/       фазы жизни компонента
├── Render Function & JSX/ ручной рендер
└── Legacy & Migration/    Vue 2 и переезд на Vue 3
```

Схема: шесть разделов ядра и их содержимое — карта навигации по теме.

```mermaid
flowchart TD
  E["<b>Essentials</b><br/>v-if · v-for · v-on · v-model · class/style · API Styles"]
  C["<b>Components</b><br/>props · события · слоты · provide/inject · встроенные"]
  S["<b>SFC</b><br/>script setup · макросы · scoped-стили"]
  L["<b>Lifecycle и рендер</b><br/>хуки · h() · VNode · JSX"]
  M["<b>Наследие</b><br/>Vue 2 · migration build"]
  E --> C --> S --> L --> M
```

## 🧱 Essentials

- [[Essentials (Vue)]] — индекс подраздела: шаблон, списки, события, формы, стили.
- [[Conditional Rendering]] — `v-if` против `v-show`, стоимость переключения, `key` для пересоздания.
- [[List Rendering & key]] — `v-for`, identity vs индекс, мутации массива, computed-фильтры.
- [[Event Handling]] — `v-on`, модификаторы, типизация обработчиков.
- [[Form Input Bindings & v-model]] — все типы полей, модификаторы, `defineModel`.
- [[Class & Style Bindings]] — объект/массив/строка, CSS-переменные, computed-классы.
- [[API Styles]] — Composition API против Options API и `setup()`.
- [[Directives]] — встроенные, кастомные, приоритеты, аргументы и модификаторы.

## 📄 Верхний уровень

- [[Template Syntax & Data Binding]] — интерполяция, `v-bind`, `v-html` и XSS, песочница выражений, разворачивание `ref`.
- [[Vue Application & createApp]] — экземпляр приложения, `app.config`, плагины, порядок инициализации, SSR.
- [[Virtual DOM, Compiler & Scheduler]] — VNode, block tree, patch flags, микрозадачная очередь, `nextTick`.
- [[Rendering Mechanism]] — как устроен рендер: компиляция, монтирование, патч.
- [[Reactivity vs Virtual DOM Lifecycle]] — как реактивность связана с циклом обновления.

## 🧩 Components

- [[Components (Vue)]] — индекс подраздела.
- [[Props & One-Way Data Flow]] — пропсы, дефолты, валидация, запрет мутации.
- [[Component Events & Emits]] — `$emit`, `defineEmits`, `v-on` на компоненте.
- [[Component v-model]] — `modelValue`, именованные модели, модификаторы.
- [[Slots & Scoped Slots]] — слоты по умолчанию, именованные, со слотами-пропсами.
- [[Fallthrough Attributes & $attrs]] — наследование атрибутов и `inheritAttrs`.
- [[Dynamic Components]] — `<component :is>`, переключение без роутера.
- [[KeepAlive]] — кеширование экземпляров между переключениями.
- [[Teleport (Components)]] — рендер за пределами родительского DOM.
- [[defineAsyncComponent]] — ленивая загрузка компонентов и Suspense.
- [[defineComponent]] — типизированный объект опций.
- [[Provide & Inject]] — передача зависимостей вглубь дерева.

## 🏗 SFC

- [[SFC]] — структура `.vue`-файла, блоки, зачем нужен формат.
- [[script setup]] — рекомендуемый синтаксис, привязки верхнего уровня.
- [[Top-level await]] — асинхронный setup и Suspense.
- [[Macros]] — `defineProps`, `defineEmits`, `defineExpose`, `defineOptions`, `defineModel`, `defineSlots`.
- [[SFC Style Blocks]] — `scoped`, `:deep()`, CSS-модули, `v-bind()` в CSS.

## 🔁 Lifecycle Hooks

- [[Lifecycle Hooks]] — обзор фаз и порядка вызовов.
- [[Composition API Hooks]] — `onMounted`, `onUpdated`, `onUnmounted`, `onErrorCaptured`.
- [[Options API Hooks]] — `created`, `mounted`, `beforeUnmount`.
- [[Server-Side Lifecycle (SSR)]] — что не выполняется на сервере.

## 🖼 Render Function & JSX

- [[Render Function]] — рендер без шаблона, когда это оправдано.
- [[h() function]] — создание VNode, пропсы, children, слоты.
- [[VNodes & Template Compilation]] — во что компилируется шаблон.
- [[Vue JSX (Babel)]] — JSX во Vue и его отличия от React.

## 🗄 Legacy & Migration (Archive)

- [[Mixins & Filters]] — механики Vue 2, заменённые композаблами.
- [[Vue 2 to Vue 3 Migration]] — breaking changes, migration build, стратегия переезда.

## Карта раздела

[[MOC 01 Core Concepts]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

## Связанное

[[Vue]] · [[Essentials (Vue)]] · [[Components (Vue)]] · [[SFC]] · [[Reactivity in Depth]]
