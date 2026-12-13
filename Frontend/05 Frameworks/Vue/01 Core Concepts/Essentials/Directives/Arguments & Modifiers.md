---
type: note
tags:
  - vue/core
  - vue/core/essentials
  - vue/core/directives
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Аргументы и модификаторы директив

У директивы Vue фиксированная грамматика: `v-имя:аргумент.модификатор="выражение"`. Аргумент уточняет, к чему применить поведение (`href`, `click`, имя слота), модификаторы — как именно (`prevent`, `number`, `prop`). Понимание этой грамматики объясняет, почему `:[attr]` иногда «не работает» и чем `.prop` отличается от обычной привязки.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Анатомия

```vue
<template>
  <!-- v-bind: аргумент — имя атрибута -->
  <a v-bind:href="url">ссылка</a>
  <a :href="url">ссылка</a>

  <!-- v-on: аргумент — имя события -->
  <button v-on:click="submit">OK</button>
  <button @click="submit">OK</button>

  <!-- v-slot: аргумент — имя слота -->
  <template v-slot:header>...</template>
  <template #header>...</template>

  <!-- модификаторы идут после аргумента, их может быть несколько -->
  <form @submit.prevent.stop="onSubmit"></form>
</template>
```

| Директива | Полная запись | Сокращение | Аргумент |
|---|---|---|---|
| `v-bind` | `v-bind:src` | `:src` | имя атрибута/пропа |
| `v-on` | `v-on:click` | `@click` | имя события |
| `v-slot` | `v-slot:default` | `#default` | имя слота |

Схема: разбор записи директивы на части и путь каждой части до `binding` в хуке.

```mermaid
flowchart TD
  A["v-имя:аргумент.модификатор"] --> B["компилятор разбирает запись"]
  B --> C{"аргумент в скобках?"}
  C -->|"да"| D["динамический: вычисляется в рантайме"]
  C -->|"нет"| E["статический аргумент"]
  D --> F["binding.arg"]
  E --> F
  B --> G["modifiers"]
  B --> H["value"]
  F --> I["хук mounted"]
  G --> I
  H --> I
  I --> J["директива читает binding"]
  J --> K["updated и unmounted"]
```

## Динамические аргументы

Квадратные скобки делают аргумент выражением:

```vue
<script setup lang="ts">
import { ref } from 'vue'

const attrName = ref<'href' | 'title'>('href')
const eventName = ref<'click' | 'mouseenter'>('click')
const url = ref('https://vuejs.org')
</script>

<template>
  <a :[attrName]="url">динамический атрибут</a>
  <button @[eventName]="onEvent">динамическое событие</button>
</template>
```

### Ограничения динамических аргументов

1. **Значение — строка или `null`.** `null` удаляет привязку. Объект или число в качестве имени атрибута не сработают.
2. **Одно выражение без пробелов и кавычек.** `:[foo + bar]` разберётся, а `:[foo bar]` — нет. Сложные имена собирайте в `computed`:

```vue
<script setup lang="ts">
import { computed } from 'vue'

const prefix = 'data'
const id = 'row-1'
const attr = computed(() => `${prefix}-${id}`)
</script>

<template>
  <!-- ❌ пробелы и лишние символы ломают парсер -->
  <div :[prefix + '-' + id]="'x'"></div>

  <!-- ✅ имя вычислено заранее -->
  <div :[attr]="'x'"></div>
</template>
```

3. **In-DOM шаблоны приводят имена к нижнему регистру.** Браузер парсит HTML до Vue, поэтому `:[someAttr]` в шаблоне, вставленном в HTML-страницу, станет `:[someattr]`. Используйте kebab-case или SFC-шаблоны (они компилируются, а не парсятся браузером).
4. **Динамический аргумент не проходит статический анализ компилятора.** Такой узел не попадает в оптимизации block tree и патчится как динамический.

## Встроенные модификаторы

### v-on

| Модификатор | Назначение |
|---|---|
| `.stop` | `stopPropagation()` |
| `.prevent` | `preventDefault()` |
| `.self` | только если `target === currentTarget` |
| `.once` | один вызов |
| `.capture` | фаза перехвата |
| `.passive` | обещание не вызывать `preventDefault` |
| `.exact` | точная комбинация системных клавиш |
| `.ctrl` `.alt` `.shift` `.meta` | системные клавиши |
| `.left` `.middle` `.right` | кнопки мыши |
| `.enter` `.tab` `.delete` `.esc` `.space` `.up` `.down` `.left` `.right` | клавиши |

Порядок модификаторов значим: `@click.prevent.self` и `@click.self.prevent` дают разный результат. Подробнее — [[Event Handling]].

### v-model

`.lazy`, `.number`, `.trim` — разбираются в [[Form Input Bindings & v-model]]. На компоненте модификаторы приходят в `defineModel` как второй элемент кортежа.

### v-bind

```vue
<template>
  <!-- .prop: записать как DOM-свойство, а не атрибут (3.2+) -->
  <div :someProperty.prop="value"></div>
  <!-- сокращение для .prop: точка перед именем -->
  <div :.someProperty="value"></div>

  <!-- .attr: форсировать атрибут -->
  <div :data-id.attr="id"></div>

  <!-- .camel: kebab-case → camelCase (нужно только для in-DOM шаблонов) -->
  <svg :view-box.camel="viewBox"></svg>
</template>
```

Vue по умолчанию сам решает, писать свойство или атрибут: если ключ есть в элементе через `in`, ставится DOM-свойство. `.prop` и `.attr` нужны для custom elements и пограничных случаев.

### .sync — устарел

`.sync` был в Vue 2 (`:title.sync="x"`). В Vue 3 удалён: используйте `v-model:title="x"`, что разворачивается в `:title` + `@update:title`.

## Кастомная директива с аргументом и модификаторами

Директива получает `binding` с полями `value`, `oldValue`, `arg`, `modifiers`, `instance`, `dir`.

```ts
// directives/tooltip.ts
import type { Directive, DirectiveBinding } from 'vue'

type Placement = 'top' | 'bottom' | 'left' | 'right'

interface TooltipEl extends HTMLElement {
  _tooltip?: HTMLDivElement
}

function position(el: TooltipEl, tip: HTMLDivElement, placement: Placement) {
  const rect = el.getBoundingClientRect()
  const offset = 8
  const map: Record<Placement, [number, number]> = {
    top: [rect.left, rect.top - offset],
    bottom: [rect.left, rect.bottom + offset],
    left: [rect.left - offset, rect.top],
    right: [rect.right + offset, rect.top],
  }
  const [x, y] = map[placement]
  tip.style.left = `${x}px`
  tip.style.top = `${y}px`
}

function getPlacement(binding: DirectiveBinding<string>): Placement {
  const [first] = Object.keys(binding.modifiers)
  return first === 'bottom' || first === 'left' || first === 'right' ? first : 'top'
}

export const vTooltip: Directive<TooltipEl, string> = {
  mounted(el, binding) {
    const placement = getPlacement(binding)
    const tip = document.createElement('div')
    tip.className = `tooltip tooltip--${placement}`
    tip.textContent = binding.value
    document.body.appendChild(tip)
    position(el, tip, placement)
    el._tooltip = tip
  },
  updated(el, binding) {
    // модификаторы могли измениться — пересчитываем позицию
    if (el._tooltip) position(el, el._tooltip, getPlacement(binding))
    if (el._tooltip && binding.value !== binding.oldValue) {
      el._tooltip.textContent = binding.value
    }
  },
  unmounted(el) {
    el._tooltip?.remove()
    delete el._tooltip
  },
}
```

```vue
<script setup lang="ts">
import { vTooltip } from './directives/tooltip'
</script>

<template>
  <!-- аргумент не нужен, модификатор задаёт позицию -->
  <button v-tooltip.bottom="'Сохранить документ'">💾</button>
</template>
```

> [!tip] В `<script setup>` локальная директива должна называться `vSomething`, чтобы в шаблоне работать как `v-something`. Аргумент (`v-tooltip:arg`) доступен в `binding.arg`, но для позиционирования читаемее модификаторы.

## Связанное

[[Directives]] · [[Custom Directives]] · [[Built-in Directives]] · [[Directive Priority]] · [[Event Handling]]
