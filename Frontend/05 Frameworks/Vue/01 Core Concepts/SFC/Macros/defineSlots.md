---
type: note
tags:
  - vue/core
  - vue/core/macros
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# defineSlots(): типизация слотов

`defineSlots()` — type-only макрос `<script setup>`, который объявляет контракт слотов компонента: имена, обязательность и пропсы, которые слот получает. В рантайме он не существует (компилятор его удаляет), но даёт родителю автодополнение имён и проверку `slot props` в `vue-tsc`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `defineSlots` стабилен с Vue 3.3.

Схема: тип, переданный в `defineSlots`, и что из него получают шаблон, редактор и родитель.

```mermaid
flowchart LR
    A["defineSlots с типом"] --> B["тип слота это функция"]
    B --> C["аргумент описывает slot props"]
    B --> D["вопросительный знак делает слот необязательным"]
    A --> E["возвращаемый объект slots"]
    E --> F["$slots в шаблоне"]
    A --> G["vue-tsc и Volar"]
    G --> H["проверка имён и slot props у родителя"]
    A --> I["generic-параметр компонента"]
    I --> J["тип slot props выводится из данных"]
```

## Синтаксис

Макрос принимает **только тип** и не принимает аргументов. Возвращает объект слотов, типизированный этим типом.

```vue
<script setup lang="ts">
const slots = defineSlots<{
  default?: (props: { item: string; index: number }) => any
  header?: (props: { count: number }) => any
  footer?: () => any
}>()
</script>

<template>
  <header><slot name="header" :count="3" /></header>

  <ul>
    <li v-for="(item, index) in ['a', 'b', 'c']" :key="item">
      <slot :item="item" :index="index" />
    </li>
  </ul>

  <footer><slot name="footer" /></footer>
</template>
```

Тип значения слота — функция: первый аргумент описывает **slot props**, которые компонент передаёт через `<slot :item="..." />`. Возвращаемый тип игнорируется (можно писать `any`), сейчас он не участвует в проверке контента.

`?` делает слот необязательным. Если `?` не указан, родитель, не передавший слот, получит ошибку типов; в рантайме Vue всё равно не упадёт — просто отрендерит пустоту.

## Именованные слоты и slot props

```vue
<!-- DataTable.vue -->
<script setup lang="ts" generic="T extends { id: string | number }">
defineProps<{ rows: T[] }>()

defineSlots<{
  // обязательный слот с двумя параметрами
  'cell': (props: { row: T; column: string }) => any
  // необязательный слот заголовка без параметров
  'header'?: (props: { columns: string[] }) => any
  // слот пустого состояния
  'empty'?: () => any
}>()
</script>

<template>
  <table>
    <thead>
      <slot name="header" :columns="['id', 'name']" />
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.id">
        <td v-for="column in ['id', 'name']" :key="column">
          <slot name="cell" :row="row" :column="column" />
        </td>
      </tr>
    </tbody>
  </table>
</template>
```

```vue
<!-- Parent.vue: row выведен из DataTable как T, column — string -->
<DataTable :rows="users">
  <template #header="{ columns }">
    <tr><th v-for="c in columns" :key="c">{{ c }}</th></tr>
  </template>

  <template #cell="{ row, column }">
    {{ column === 'name' ? row.name : row.id }}
  </template>

  <template #empty>
    <p>Нет данных</p>
  </template>
</DataTable>
```

Имена слотов в типе пишутся строковыми литералами, если содержат дефис или точку: `'cell-content'`, `'item.title'`.

## Доступ к слотам в шаблоне

В шаблоне объект слотов доступен как `$slots`. Тип `$slots` берётся из `defineSlots`, поэтому вызовы проверяются:

```vue
<template>
  <!-- опциональный слот: проверяем наличие, рендерим через <slot> -->
  <div v-if="$slots.header" class="header">
    <slot name="header" />
  </div>

  <!-- передача props в слот -->
  <slot name="footer" :year="2026" />
</template>
```

В `<script setup>` используйте **возвращаемое значение** `defineSlots()`, а не `useSlots()`: `useSlots()` возвращает общий `Slots` (`Record<string, Slot | undefined>`) и не знает о вашем типе.

```ts
const slots = defineSlots<{ default?: (props: { label: string }) => any }>()

// проверка наличия и вызов с типизированными props
if (slots.default) {
  const nodes = slots.default({ label: 'Готово' })
  console.log(nodes.length)
}
```

> [!tip] `slots` — **не реактивный** объект: он обновляется перед каждым рендером, но подписки на него нет. Побочные эффекты на появление/исчезновение слота вешайте в `onBeforeUpdate`, а не в `watch`.

## Generic-слоты

Слоты могут использовать generic-параметр компонента — тип пропсов слота выводится из фактического типа данных:

```vue
<!-- List.vue -->
<script setup lang="ts" generic="T">
const props = defineProps<{
  items: T[]
  keyOf: (item: T) => string | number
}>()

defineSlots<{
  default?: (props: { item: T; index: number; total: number }) => any
  empty?: () => any
}>()
</script>

<template>
  <ul v-if="props.items.length">
    <li v-for="(item, index) in props.items" :key="keyOf(item)">
      <slot :item="item" :index="index" :total="props.items.length" />
    </li>
  </ul>
  <slot v-else name="empty" />
</template>
```

```vue
<!-- Parent.vue: item выведен как User -->
<List :items="users" :key-of="(u) => u.id">
  <template #default="{ item, index }">
    {{ index + 1 }}. {{ item.name }}
  </template>
  <template #empty>Список пуст</template>
</List>
```

`generic="T"` требует `lang="ts"` и работает только в `<script setup>`. Ограничения: `T` нельзя использовать в runtime-коде (только в типах), а для `keyOf` в проде нужна реальная функция — generic-параметр стирается.

## Ограничения

- **Только `<script setup>`.** В обычном `setup()` слоты типизируются через `defineComponent` и `slots`-опцию, `defineSlots` там недоступен.
- **Контент слота не проверяется.** Тип гарантирует имена и slot props, но не то, что родитель положил допустимые узлы.
- **Возвращаемый тип функции слота игнорируется.** `any` — норма.
- **Динамические имена слотов не типизируются.** `<slot :name="dynamic" />` — вне контракта; для динамики используйте `v-for` по известному union.
- **Рекурсивные компоненты.** При форвардинге слотов самому себе (`<slot v-bind="slotProps" />`) TypeScript не выведет тип и пожалуется на `any` — нужен явный `defineSlots`, иначе будет ошибка `'slotProps' implicitly has type 'any'`.
- **Нужен Volar/vue-tsc.** Без language tools макрос не даёт ничего, кроме ошибки «defineSlots is not defined».

## Чем отличается от runtime-объявления

В Options API слоты не объявляются вовсе — они приходят в `this.$slots` как есть. `defineSlots` — чисто контракт для типов и подсказок IDE; на поведение `<slot>` он не влияет, дефолтный контент по-прежнему задаётся внутри `<slot>...</slot>`.

```vue
<template>
  <!-- дефолтный контент: если слот не передан -->
  <slot name="footer">
    <small>© 2026</small>
  </slot>
</template>
```

## Связанное

[[Slots & Scoped Slots]] · [[Macros]] · [[Generic Components]] · [[TypeScript with Vue]] · [[defineProps (Destructure & Defaults)]]
