---
type: note
tags:
  - vue/handbook
  - vue/handbook/interview
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Как реализовать v-model у поля и у компонента

Ввод изменил текст внутри поля, но подпись рядом осталась прежней. Сначала определите, где хранится значение и какое событие обновляет его у владельца.

Схема: двусторонняя связка — значение идёт вниз через prop или атрибут, событие возвращается наверх и пишется в `ref`.

```mermaid
flowchart TD
  S["ref value у родителя"] -->|"значение вниз"| P["prop modelValue или атрибут value"]
  P --> W{"что принимает значение?"}
  W -->|"дочерний компонент"| M["defineModel или пара prop и emit"]
  W -->|"input в DOM"| I["value у поля ввода"]
  M -->|"update:modelValue"| U["обработчик события"]
  I -->|"событие input"| U
  U -->|"запись в ref"| S
```

## Обычный ввод

```vue
<script setup lang="ts">
import { ref } from 'vue'
const value = ref('')
function change(event: Event) {
  if (event.target instanceof HTMLInputElement) value.value = event.target.value
}
</script>

<template>
  <label>Название <input :value="value" @input="change"></label>
  <p>Введено {{ value }}</p>
</template>
```

`value` получает строку из события, а Vue обновляет подпись. Это упрощённая модель текстового поля. Встроенный `v-model` учитывает и другие случаи, включая композиционный ввод. Для флажка и списка выбора правила отличаются.

## Собственное поле NameField.vue

```vue
<script setup lang="ts">
const name = defineModel<string>({ required: true })
</script>

<template>
  <label>Название <input v-model="name"></label>
</template>
```

Родитель передаёт переменную через `<NameField v-model="title" />`. Начиная с Vue 3.4, `defineModel` описывает пару `modelValue` и `update:modelValue`. Объявление `required` здесь означает, что родитель должен передать значение.

## Тот же контракт на Options API

```vue
<script>
export default {
  props: { modelValue: { type: String, required: true } },
  emits: ['update:modelValue'],
  computed: {
    name: {
      get() { return this.modelValue },
      set(value) { this.$emit('update:modelValue', value) }
    }
  }
}
</script>

<template>
  <label>Название <input v-model="name"></label>
</template>
```

Проверьте оба направления. Введите название и посмотрите, обновился ли `title` у родителя. Затем очистите `title` программно. Поле тоже должно опустеть. Если сохранилось старое название, проверьте, не создана ли независимая копия начального пропса.

[Vue · Component v-model](https://vuejs.org/guide/components/v-model.html)

## Связанное

- [[Component v-model]]
- [[Form Input Bindings & v-model]]
- [[defineModel]]
- [[Template Refs]]
- [[Interview]]
