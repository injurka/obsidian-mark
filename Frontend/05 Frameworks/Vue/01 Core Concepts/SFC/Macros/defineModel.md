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

# defineModel

`defineModel` объявляет проп и событие обновления, а внутри `<script setup>` возвращает ref. Макрос стабилен с Vue 3.4. Как устроен контракт родителя и дочернего компонента, разобрано в [[Component v-model]].

## Тип и начальное значение

```vue
<script setup lang="ts">
const quantity = defineModel<number>({ required: true })
</script>

<template>
  <button @click="quantity++">В корзине {{ quantity }}</button>
</template>
```

В родителе создайте `const count = ref(0)` и передайте `<QuantityButton v-model="count" />`. После клика оба компонента увидят `1`.

- `defineModel<number>()` допускает `undefined`.
- `required: true` делает проп обязательным. Это требование к значению, родитель может передать его и без обработчика обновления.
- `default: 1` задаёт начальное значение у ребёнка. Если родитель передал ref со значением `undefined`, он останется пустым до первого обновления. Инициализируйте состояние в родителе, когда значения должны совпадать с первого рендера.

Схема обмена данными между компонентами.

```mermaid
flowchart TD
    P["Родитель: v-model=count"] --> PM["проп modelValue"]
    PM --> DM["defineModel в дочернем компоненте"]
    DM --> L["локальный writable ref model.value"]
    L --> E["emit update:modelValue"]
    E --> PR["ref родителя обновлён"]
    PR --> PM
    DM --> OPT["опции: имя модели, required и default, get и set, modifiers"]
```

## Имена и пользовательские модификаторы

```vue-html
<NameFields v-model:first-name.capitalize="first" v-model:last-name="last" />
```

У каждой модели свои модификаторы. `.capitalize` передаёт флаг, преобразование выполняет `set`. В примере заглавной станет только первая буква имени. Для фамилии флаг не передан.

```vue
<script setup lang="ts">
function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const [firstName, firstMods] = defineModel<string, 'capitalize'>('firstName', {
  required: true,
  set(value: string): string {
    return firstMods.capitalize ? capitalize(value) : value
  },
})
const [lastName, lastMods] = defineModel<string, 'capitalize'>('lastName', {
  required: true,
  set(value: string): string {
    return lastMods.capitalize ? capitalize(value) : value
  },
})
</script>

<template>
  <label>Имя <input v-model="firstName"></label>
  <label>Фамилия <input v-model="lastName"></label>
</template>
```

## Чтение и запись

`get` преобразует значение при чтении, `set` подготавливает его перед отправкой. Оставляйте оба преобразования чистыми. Если нужно сохранить данные на сервере после смены значения, подпишитесь на модель через `watch`.

Для модели-объекта присваивайте `model.value = { ...model.value, name }`. Вложенная мутация `model.value.name = name` изменит общий объект в обход сеттера модели и события обновления.

## Проверка

Введите «иван» и «петров». В родителе должны оказаться «Иван» и «петров». Добавьте `.capitalize` для фамилии и повторите проверку с новым значением.

[Документация Vue о модификаторах](https://vuejs.org/guide/components/v-model.html#handling-v-model-modifiers)

## Связанное

- [[Component v-model]]
- [[defineProps (Destructure & Defaults)]]
- [[defineEmits]]
- [[SFC]]
