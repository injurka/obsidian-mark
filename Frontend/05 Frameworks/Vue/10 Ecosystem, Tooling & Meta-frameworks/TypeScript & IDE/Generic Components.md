---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/typescript
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Generic Components

Generic-компонент — это SFC, у которого тип зависит от того, что в него передали: `<List<User> :items="users" />` типизирует слот ровно как `User`, без `as` и `any`. Появились в Vue 3.3, синтаксис — TS-подобный список параметров в атрибуте `generic`.

> [!info] Актуально на декабрь 2026: generic-компоненты стабильны с Vue 3.3; вывод в шаблоне и директива `@vue-generic` требуют свежего language-tools (3.4.1).

Схема: параметр T проходит через props, emits, slots и defineModel, а конкретный тип выводится из props родителя.

```mermaid
flowchart TD
  G["generic=T"] --> P["defineProps: items T[]"]
  G --> E["defineEmits: item T"]
  G --> S["defineSlots: item T"]
  G --> M["defineModel T"]
  P --> INF["вывод T из props"]
  INF --> PAR["List<User>"]
  PAR --> SLOT["слот: item User"]
  PAR --> EM["emit: только User"]
  M --> VM["v-model: тип родителя"]
  S --> NOINF["слоты не выводят T"]
  NOINF --> EXPL["@vue-generic"]
```

## Синтаксис

```vue
<script setup lang="ts" generic="T">
defineProps<{ items: T[]; selected: T }>()
</script>
```

Значение `generic` — это буквально то, что стоит между `<...>` в TypeScript: ограничения, дефолты, несколько параметров, импортированные типы.

```vue
<script
  setup
  lang="ts"
  generic="T extends string | number, U extends Item = Item"
>
import type { Item } from './types'

defineProps<{ id: T; list: U[] }>()
</script>
```

## Типизация props, emits и слотов

```vue
<!-- List.vue -->
<script setup lang="ts" generic="T extends { id: string | number }">
defineProps<{
  items: readonly T[]
  selected?: T
}>()

const emit = defineEmits<{
  select: [item: T]
}>()

defineSlots<{
  default: (props: { item: T; index: number }) => unknown
  empty?: () => unknown
}>()
</script>

<template>
  <ul>
    <li v-for="(item, index) in items" :key="item.id">
      <slot :item="item" :index="index">{{ item.id }}</slot>
    </li>
    <li v-if="!items.length"><slot name="empty">Пусто</slot></li>
  </ul>
</template>
```

У родителя слот получает `item: User`, а `emit('select', ...)` принимает только `User` — это и есть весь смысл generic.

## Table<T>: ключи колонок как типы

```vue
<!-- DataTable.vue -->
<script setup lang="ts" generic="T extends Record<string, unknown>">
defineProps<{
  rows: readonly T[]
  columns: readonly { key: keyof T; label: string }[]
}>()
</script>

<template>
  <table>
    <thead>
      <tr><th v-for="col in columns" :key="String(col.key)">{{ col.label }}</th></tr>
    </thead>
    <tbody>
      <tr v-for="(row, i) in rows" :key="i">
        <td v-for="col in columns" :key="String(col.key)">{{ row[col.key] }}</td>
      </tr>
    </tbody>
  </table>
</template>
```

Опечатка в `key: 'emial'` теперь ошибка компиляции, а не пустая колонка в проде.

## generic + defineModel

```vue
<script setup lang="ts" generic="T">
const model = defineModel<T>({ required: true })
const props = defineProps<{ options: readonly T[] }>()

function pick(event: Event) {
  const index = Number((event.target as HTMLSelectElement).value)
  model.value = props.options[index]
}
</script>

<template>
  <select :value="model" @change="pick">
    <option v-for="(opt, i) in options" :key="i" :value="i">{{ opt }}</option>
  </select>
</template>
```

`v-model` такого компонента проверяется по типу значения у родителя: передал `Ref<Genre>` — получил `Genre`, а не `unknown`.

## Когда вывод не срабатывает

| Ситуация | Что происходит | Решение |
|---|---|---|
| `T` выводится только из слота | вывода нет: слоты не участвуют в inference | задать `T` явно через `@vue-generic` |
| `items` — union разных типов | `T` = union, слот получает union | разнести на два списка или сузить тип |
| `T` не встречается в props | выведется `unknown` | дефолт `generic="T = string"` |
| `v-model` на абстрактном id | тип значения неоднозначен | `@vue-generic {import('@/api').Actor}` |

Явная подстановка в шаблоне (language-tools 3.x):

```vue
<template>
  <!-- @vue-generic {import('@/api').Actor} -->
  <ApiSelect v-model="actorId" endpoint="/api/actors" />

  <!-- @vue-generic {import('@/api').Genre} -->
  <ApiSelect v-model="genreIds" endpoint="/api/genres" />
</template>
```

## Ссылка на generic-компонент

`InstanceType<typeof Comp>` для generic-компонента **не работает**: тип зависит от подстановки. Нужен `ComponentExposed` из `vue-component-type-helpers`:

```ts
import type { ComponentExposed } from 'vue-component-type-helpers'
import MyGenericModal from './MyGenericModal.vue'

const modal = useTemplateRef<ComponentExposed<typeof MyGenericModal>>('modal')
```

## Ограничения

- Только `<script setup>`: в Options API и в обычном `<script>` с `defineComponent` такого атрибута нет.
- Generic живёт **только в типах**: в рантайме props проверяются обычными конструкторами, ничего не сериализуется.
- `T` нельзя использовать в шаблоне как тип — только через значения (slot props, `v-for`, `defineModel`).
- Сложные условные типы (`T extends X ? A : B`) в props часто ломают вывод: компилятор сдаётся и выдаёт `unknown`.
- Рекурсивные generic-компоненты (дерево) требуют явного `defineSlots`, иначе слот-пропсы `any`.
- Сообщения об ошибках у generic-компонентов заметно хуже, чем у обычных: `T` в тексте ошибки ничего не говорит о реальном типе.

## Когда generic не нужен

- Вариантов два-три и они известны: `props: { value: string | number }` читается лучше, чем `<T>`.
- Тип нужен ровно в одном месте: хватит generic-функции в composable, компонент останется простым.
- Проверка по сути рантаймовая (валидация API-ответа): generic создаёт иллюзию безопасности, схему всё равно надо парсить (Zod/Valibot).
- Команда младше уровня «свободно читаю `UnwrapRef`»: generic-компонент в UI-ките превращается в нечитаемый контракт.

Правило: generic оправдан, когда компонент — **контейнер над коллекцией или полем формы**, и тип элемента должен дойти до слота/эмита. Во всех остальных случаях — union.

## Связанное

[[TypeScript with Vue]]
[[defineSlots]]
[[defineModel]]
[[Vue Language Tools (Volar)]]
[[vue-tsc (Type Checking)]]
