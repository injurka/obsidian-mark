---
type: note
tags:
  - vue/core
  - vue/core/components
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Component v-model

`v-model` на компоненте — синтаксический сахар для пары «prop + событие обновления»: `v-model="x"` разворачивается в `:modelValue="x"` и `@update:modelValue="x = $event"`. С Vue 3.4 это пишется одной строкой через `defineModel()`, и вручную объявлять prop с emit больше не нужно.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `defineModel` — стабилен с 3.4.

## Что именно разворачивает `v-model`

```vue-html
<MyInput v-model="text" />

<!-- компилятор превращает в: -->
<MyInput :model-value="text" @update:model-value="text = $event" />
```

Отсюда контракт компонента: принять `modelValue`, сообщить `update:modelValue`. Аргумент `v-model:title` меняет имя пары на `title` / `update:title`.

Схема: одна пара prop и события, которую `v-model` разворачивает, и куда её сворачивает `defineModel`.

```mermaid
flowchart TD
  A["Родитель: v-model на компоненте"] --> B[":model-value = text"]
  A --> C["@update:model-value"]
  B --> D["prop modelValue в ребёнке"]
  D --> M["defineModel(): ref-зеркало"]
  M -->|"model.value = x"| E["emit update:modelValue"]
  E --> C
  C -->|"text = событие"| A
```

## `defineModel()` — базовый вариант

```vue
<!-- components/MyInput.vue -->
<script setup lang="ts">
const model = defineModel<string>() // → Ref<string | undefined>
</script>

<template>
  <input v-model="model" />
</template>
```

```vue-html
<!-- родитель -->
<MyInput v-model="text" />
```

`defineModel()` возвращает ref, который работает как локальное зеркало: чтение отдаёт значение родителя, запись эмитит `update:modelValue`. Родитель не обязан применять изменение — но обычно применяет, и тогда значение синхронизируется.

Под капотом компилятор разворачивает вызов примерно в это:

```ts
const props = defineProps({ modelValue: { type: String } })
const emit = defineEmits(['update:modelValue'])
const model = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})
```

| Способ | Объявление | Строк кода | Когда |
|---|---|---|---|
| `defineModel()` | один макрос | 1 | дефолт в 3.4+ |
| prop + emit вручную | `defineProps` + `defineEmits` + обработчик | 5+ | нужен полный контроль (например, отложенный emit) |
| `computed` get/set | `defineProps` + `computed` | 6+ | 3.0–3.3, или значение нужно преобразовывать при чтении |

## Опции модели

`defineModel` принимает те же опции, что и prop: `type`, `required`, `default`, `validator`. Второй аргумент — только после имени модели, если имя задано.

```vue
<script setup lang="ts">
const title = defineModel<string>('title', { required: true })
const count = defineModel<number>({ type: Number, default: 0 })
</script>
```

> [!warning] `default` у модели рассинхронизирует стороны
> Если родитель не передал значение, у ребёнка будет дефолт, а у родителя — `undefined`. Родитель начнёт слать `undefined` при следующей записи. Для опциональной модели используй `defineModel<T | undefined>()` и обрабатывай `undefined` явно.

## Аргументы: `v-model:title`

```vue-html
<BookCard v-model:title="bookTitle" v-model:author="bookAuthor" />
```

```vue
<!-- components/BookCard.vue -->
<script setup lang="ts">
const title = defineModel<string>('title')
const author = defineModel<string>('author')
</script>

<template>
  <input v-model="title" />
  <input v-model="author" />
</template>
```

Имя аргумента должно быть строковым литералом: динамическое имя (`v-model:[key]`) внутри компонента не поддержано — там понадобится ручная пара prop/emit.

## Несколько `v-model` в одной форме

```vue
<!-- components/UserForm.vue -->
<script setup lang="ts">
const first = defineModel<string>('firstName', { default: '' })
const last = defineModel<string>('lastName', { default: '' })
const agree = defineModel<boolean>('agree', { default: false })
</script>

<template>
  <form class="user-form">
    <input v-model="first" placeholder="Имя" />
    <input v-model="last" placeholder="Фамилия" />
    <label><input v-model="agree" type="checkbox" /> Согласен</label>
  </form>
</template>
```

```vue-html
<UserForm
  v-model:first-name="firstName"
  v-model:last-name="lastName"
  v-model:agree="agreed"
/>
```

В шаблоне аргументы пишутся kebab-case (`v-model:first-name`), в компоненте — camelCase (`defineModel('firstName')`).

## Модификаторы

`.trim`, `.number`, `.lazy` — это модификаторы `v-model`, но на компоненте они **не применяются автоматически**: компонент получает их как флаги и решает сам, что с ними делать.

```vue
<script setup lang="ts">
const [model, modifiers] = defineModel<string>({
  set(value) {
    if (modifiers.trim) return value.trim()
    if (modifiers.capitalize) {
      return value.charAt(0).toUpperCase() + value.slice(1)
    }
    return value
  },
})
</script>

<template>
  <input v-model="model" />
</template>
```

```vue-html
<MyInput v-model.trim.capitalize="text" />
```

`modifiers` — объект вида `{ trim: true, capitalize: true }`. `get` в опциях `defineModel` нужен, если значение надо преобразовать при чтении (например, привести к локали), а `set` — при записи.

Если компонент сам использует модификатор на нативном инпуте, он просто пробрасывает его дальше:

```vue-html
<input v-model.trim="model" />
```

## `computed` get/set — способ до 3.4

Работает и сейчас: иногда нужен, когда `defineModel` недоступен (не-SFC компонент, `setup()` без макросов) или когда emit должен быть отложенным.

```vue
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const model = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})
</script>

<template>
  <input v-model="model" />
</template>
```

`computed` с сеттером — тот же контракт, но без макроса: компилятор не знает о модели, и в `v-model`-аргументах придётся вручную поддерживать `modelModifiers`.

> [!tip] Кэш и лишние записи
> `computed` кэширует чтение, а `defineModel` — локальное зеркало. Если компонент много пишет (drag, resize), локальное зеркало экономит эмиты: значение меняется в ребёнке, а наверх уходит одно событие.

## Типизация

```ts
// значение может быть undefined
const model = defineModel<string>()            // Ref<string | undefined>
// required убирает undefined
const model = defineModel<string>({ required: true }) // Ref<string>
// типизация модификаторов вторым параметром
const [value, mods] = defineModel<string, 'trim' | 'uppercase'>()
// mods: Record<'trim' | 'uppercase', true | undefined>
```

Для `defineModel` с несколькими типами удобно описывать отдельный интерфейс и передавать его в `defineModel<FormValue>()`, а не собирать union из трёх строк.

## Пример: поле с валидацией

```vue
<!-- components/PriceInput.vue -->
<script setup lang="ts">
import { computed } from 'vue'

// одна модель + модификатор: [ref, modifiers]
const [model, modifiers] = defineModel<number, 'currency'>({ required: true })

const formatted = computed(() =>
  modifiers.currency
    ? new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' }).format(model.value)
    : String(model.value),
)

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value
    .replace(/[^\d.,]/g, '')
    .replace(',', '.')
  model.value = Number(raw) || 0
}
</script>

<template>
  <input :value="formatted" inputmode="decimal" @input="onInput" />
</template>
```

```vue-html
<PriceInput v-model="price" />
<PriceInput v-model.currency="price" />
```

Валидацию значения наружу лучше отдавать событием (`validate`), а не блокировать запись: иначе родитель и ребёнок разойдутся в том, что считается текущим значением.

## Подводные камни

- **`default` у модели** — рассинхрон сторон (см. выше), если родитель не передаёт значение.
- **Дублирование prop**: `defineModel('title')` уже объявляет prop `title`; не объявляй его повторно в `defineProps` — получишь конфликт объявлений.
- **Модификаторы на компоненте не работают сами** — их надо реализовать в `set` или пробросить на нативный input.
- **`v-model` без аргумента — всегда `modelValue`**: `v-model:model-value` и `v-model` — одно и то же.
- **Не пиши в `model.value` внутри `computed`-геттера** — это цикл: чтение вызывает запись, запись эмитит, родитель обновляет prop.
- **`defineModel` только в `<script setup>`**: в `setup()` используй `useModel(props, 'modelValue')` из `vue` (3.4+) либо `computed`-пару.

## Практика

**Упражнение.** Собрать `TagPicker.vue` с двумя моделями (`tags` и `max`) и модификатором `.lowercase`, попутно воспроизведя рассинхрон из-за `default` у модели. 35–40 минут.

- **Шаги:**
    1. `const tags = defineModel<string[]>({ required: true })`. Добавляй и удаляй теги только новым массивом (`tags.value = [...tags.value, tag]`), а не через push.
    2. Добавь вторую модель `max` без дефолта и подключи её как `v-model:max`. В ребёнке читай `max.value ?? 5`, чтобы опциональная модель не ломала ограничение.
    3. Сделай поле поиска с `const [query, modifiers] = defineModel<string, 'lowercase'>()` и `set`, приводящим к нижнему регистру. Проверь `v-model.lowercase` в родителе и убедись, что `.trim` без реализации ничего не обрезает.
    4. Временно добавь третью модель с `default: ''`, не передавая значение из родителя. Посмотри, как после первой записи наверх уезжает undefined, и убери default.
    5. Объяви `title` в `defineProps` рядом с `defineModel('title')` — поймай конфликт объявлений и убери дубль.

- **Критерий готовности:**
    - Ввод обновляет ref в родителе, а массив `tags` в родителе заменяется новым (старая ссылка не мутирована).
    - `v-model.lowercase` приводит значение к нижнему регистру, `.trim` без реализации не обрезает пробелы.
    - После удаления default родитель не получает undefined при записи; warning о дублировании prop отсутствует.

**Вопросы для самопроверки.**

1. Во что разворачивается `<Comp v-model:title="x" />`?
   <details><summary>Ответ</summary>В пару :title="x" и @update:title="x = $event". Аргумент меняет только имя пары, поэтому контракт компонента — prop title и эмит update:title.</details>
2. Почему `default` у `defineModel` рассинхронизирует родителя и ребёнка?
   <details><summary>Ответ</summary>Если родитель не передал значение, у ребёнка работает дефолт, а у родителя остаётся undefined. При первой записи ребёнок отправит наверх undefined, и стороны разойдутся в понимании текущего значения.</details>
3. Что будет, если объявить `title` и в `defineModel('title')`, и в `defineProps`?
   <details><summary>Ответ</summary>defineModel уже объявляет prop title, поэтому повторное объявление даёт конфликт и предупреждение. Prop модели объявляется ровно один раз — макросом модели.</details>

## Связанное

- [[defineModel]]
- [[Form Input Bindings & v-model]]
- [[Component Events & Emits]]
- [[Props & One-Way Data Flow]]
- [[custom-v-model]]
