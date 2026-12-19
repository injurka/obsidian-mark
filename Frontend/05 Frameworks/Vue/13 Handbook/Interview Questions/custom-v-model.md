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

# custom-v-model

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

## Composition API

```vue
<script setup lang="ts">
const value = ref('')
</script>

<template>
  <input type="text">
  <div>
    <span>Значение: </span>
    {{ value }}
  </div>
</template>
```

> [!INFO]- Ответ
> >
> ```ts
> < script setup lang="ts">
> import { ref, onMounted } from 'vue'
> 
> const value = ref('')
> const inputRef = ref<HTMLInputElement | null>(null)
> 
> onMounted(() => {
>   if (inputRef.value) {
>     inputRef.value.value = value.value
>   }
> })
> 
> const updateValue = (event: Event) => {
>   if (event.target) {
>     value.value = (event.target as HTMLInputElement).value
>   }
> }
> </.script>
> 
> < template>
>   < input type="text" ref="inputRef" @input="updateValue">
>   < div>
>     <span>Значение: </span>
>     {{ value }}
>   </ div>
> </ template>
> ```

## Option API

```vue
<script lang="ts">
const value = ref('')
</script>

<template>
  <input type="text">
  <div>
    <span>Значение: </span>
    {{ value }}
  </div>
</template>
```

> [!INFO]- Ответ
> >
> ```ts
> < script>
> export default {
>   name: 'VModel',
>   data() {
>     return {
>       value: '',
>     }
>   },
>   methods: {
>     updateValue(event) {
>       this.value = event.target.value;
>       this.$refs.value.textContent = this.value;
>     }
>   }
> }
> </ script>
> 
> < template>
>   < input type="text" @input="updateValue">
>   < div>
>     < span>Значение: </.span>
>     < span ref="value">{{ value }}</.span>
>   </ div>
> </.template>
> ```

## Связанное

- [[Component v-model]]
- [[Form Input Bindings & v-model]]
- [[defineModel]]
- [[Template Refs]]
- [[Interview]]
