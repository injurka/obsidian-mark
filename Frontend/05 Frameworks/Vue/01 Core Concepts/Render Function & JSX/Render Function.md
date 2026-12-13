---
type: hub
tags:
  - vue/core
  - vue/core/render
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Render Function

Render-функция — это функция, возвращающая VNode; шаблон компилируется именно в неё. Писать её руками нужно редко: когда разметка зависит от данных настолько, что шаблон превращается в лестницу `v-if`, или когда компонент-обёртка должен работать с произвольными vnode.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode — в Vapor-компонентах VDOM-рендер-функции не используются, шаблон компилируется в прямые DOM-операции).

Схема: шаблон, `h()` и JSX сходятся в одном месте — дереве VNode, из которого дальше получается DOM.

```mermaid
flowchart TD
    T["Шаблон"] --> C["компилятор SFC"]
    C --> R["готовая render-функция"]
    H["h() вызовы"] --> V["VNode-дерево"]
    J["JSX-разметка"] --> H
    R --> V
    V --> M["mount: создание DOM"]
    M --> PT["patch: сравнение с прошлым деревом"]
    PT --> U["точечное обновление DOM"]
```

## Как это выглядит

```vue
<script setup lang="ts">
import { h } from 'vue'

const props = defineProps<{ level: 1 | 2 | 3 }>()

// заголовок с динамическим тегом: h('h' + level) вместо трёх v-if
const Heading = () => h(`h${props.level}`, { class: 'title' }, 'Заголовок')
</script>

<template>
  <component :is="Heading" />
</template>
```

Тот же компонент в JSX:

```tsx
const Heading = () => {
  const Tag = `h${props.level}` as 'h1' | 'h2' | 'h3'
  return <Tag class="title">Заголовок</Tag>
}
```

А так выглядит render-функция в «сыром» виде — через опцию `render`:

```ts
import { defineComponent, h, ref } from 'vue'

export default defineComponent({
  setup() {
    const count = ref(0)
    // setup возвращает функцию — она будет вызываться на каждый рендер
    return () => h('button', { onClick: () => count.value++ }, count.value)
  },
})
```

> [!warning] Возвращай функцию, а не значение
> `setup()` вызывается один раз, а возвращённая функция рендера — на каждое обновление. `return h(...)` вместо `return () => h(...)` даст статичный, никогда не обновляющийся UI.

## 🧩 Заметки раздела

- [[VNodes & Template Compilation]] — из чего состоит VNode (`type`, `props`, `children`, `key`, `shapeFlag`), как шаблон компилируется в render, block tree, patch flags, нормализация children и почему нельзя хранить vnode в `ref`.
- [[h() function]] — сигнатуры `h()`, props против атрибутов, события `onXxx`, слоты и нормализация детей.
- [[Vue JSX (Babel)]] — синтаксис JSX в Vue: `@vitejs/plugin-vue-jsx`, отличия от React (атрибут `class`, `v-model`, слоты), типизация.

## Шаблон, render-функция или JSX

| Критерий | Шаблон | `h()` | JSX |
|---|---|---|---|
| Компилятор оптимизирует | да (patch flags, hoisting) | нет | частично |
| Динамический тег/структура | через `<component :is>` | естественно | естественно |
| Читаемость для вёрстки | высокая | низкая | средняя |
| TS-поддержка | хорошая (Volar) | средняя | хорошая |
| Отладка в DevTools | полная | полная | полная |
| Когда выбирать | 95% кода | библиотеки, обёртки над vnode | команда пришла из React |

Практическое правило: шаблон по умолчанию, `h()` — для renderless-компонентов, фабрик узлов и мест, где нужен полный контроль над vnode-деревом, JSX — если команда уже мыслит компонентами-функциями.

## Что стоит помнить

- Все vnode в дереве должны быть уникальны: один и тот же объект нельзя вставить дважды, нужен новый `h(...)` на каждое место.
- VNode — снимок рендера; хранить его в `ref` бессмысленно и вредно (см. [[VNodes & Template Compilation]]).
- Встроенные компоненты (`KeepAlive`, `Teleport`, `Transition`, `Suspense`) в render-функциях нужно импортировать из `vue`.
- `v-model` на компоненте вручную разворачивается в `modelValue` + `onUpdate:modelValue`.
- `withDirectives()` — единственный способ навесить директиву вручную; в JSX работают обычные `v-*`-директивы.

## Связанное

- [[Rendering Mechanism]] — общий конвейер compile → mount → patch.
- [[Virtual DOM, Compiler & Scheduler]] — компилятор, планировщик обновлений, `nextTick`.
- [[Renderless Components]] — компоненты без разметки, где render-функции уместнее всего.
- [[Components (Vue)]] — контракт компонента, внутри которого живёт render.
