---
type: note
tags:
  - vue/handbook
  - vue/handbook/composables
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Управляемый переключатель через props и emit

У карточки товара есть кнопка «В избранное». Пользователь может нажать её, а родительский экран может сбросить выбор. Чтобы состояния не разошлись, единственное сохранённое значение принадлежит родителю. Кнопка читает переданное значение и сообщает о желаемом изменении.

## Файл use-sync-props.ts

Достаточно Vue и TypeScript. Помощник ниже работает с обычной моделью `modelValue`. Реактивный getter вычисляемого значения читает текущий prop, а setter вызывает типизированное событие.

```ts
import { computed, type WritableComputedRef } from 'vue'

export function useSyncProps<T>(
  props: Readonly<{ modelValue: T }>,
  emit: (event: 'update:modelValue', value: T) => void
): WritableComputedRef<T> {
  return computed({
    get: () => props.modelValue,
    set: value => emit('update:modelValue', value)
  })
}
```

## Дочерний компонент FavoriteToggle.vue

```vue
<script setup lang="ts">
import { useSyncProps } from './use-sync-props'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const favorite = useSyncProps<boolean>(props, emit)
</script>

<template>
  <button type="button" :aria-pressed="favorite" @click="favorite = !favorite">
    В избранное
  </button>
</template>
```

Тип `[value: boolean]` означает, что после имени события передаётся один логический аргумент. Запись `[void]` описала бы другой контракт. Возвращаемый самим `emit` тип `void` не связан с типом отправляемого значения.

## Родительский компонент

```vue
<script setup lang="ts">
import { ref } from 'vue'
import FavoriteToggle from './FavoriteToggle.vue'

const saved = ref(false)
</script>

<template>
  <FavoriteToggle v-model="saved" />
  <button type="button" @click="saved = false">Сбросить</button>
</template>
```

При клике вычисляемое свойство получает желаемое значение. Событие `update:modelValue` доходит до родителя, `v-model` записывает его в `saved`, обновлённый prop возвращается к кнопке. После клика атрибут `aria-pressed` становится `true`. Внешний сброс меняет его обратно на `false`. Замени `v-model="saved"` на `:model-value="saved"` без обработчика. Тогда даже после клика значение останется родительским.

## Почему здесь нет двух watch

Копия через `ref(props.modelValue)` сохранила бы только начальное значение. Два взаимных наблюдателя потребовали бы отдельно договориться о порядке обновления, сравнении и сбросе. Здесь изменения идут через событие в одну сторону и prop в другую. Отдельных подписок и ручной очистки нет.

В Vue 3.4 и новее для обычного SFC тот же стандартный контракт короче выразить через `defineModel<boolean>({ required: true })`. Явная версия полезна там, где нужно видеть границу между запросом и подтверждением. Для именованной модели, например `v-model:open`, вместе меняются имя пропса и имя события.

[[Component v-model]] · [[defineModel]] · [[custom-v-model]] · [[Composables (Vue Custom)]] · [Vue · v-model компонента](https://vuejs.org/guide/components/v-model.html)
