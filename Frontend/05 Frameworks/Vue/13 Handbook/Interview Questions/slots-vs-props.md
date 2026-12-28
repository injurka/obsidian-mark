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

# Props, слоты и модели компонента

Карточке товара нужны название, цена и область действий. Название и цену удобно передать как данные. Содержимое области действий зависит от страницы. В каталоге это кнопка добавления в корзину, а в избранном — кнопка удаления из подборки. Для разметки такой области подходит именованный слот.

Схема выбора зависит от того, кто задаёт данные, а кто отвечает за содержимое области.

```mermaid
flowchart TD
  A{"Что должен определить родитель?"}
  A -->|Данные| B["Prop"]
  A -->|Разметку| C{"Нужны значения из потомка?"}
  A -->|Редактируемое значение| D["v-model · свойство и событие обновления"]
  C -->|Нет| E["Обычный слот"]
  C -->|Да| F["Слот с параметрами"]
```

## Слот может использовать данные обеих сторон

### ProductCard.vue

```vue
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ title: string; price: number }>()
const priceLabel = computed(() => props.price + ' ₽')
</script>

<template>
  <article>
    <h2>{{ title }}</h2>
    <p>{{ priceLabel }}</p>
    <slot />
    <div v-if="$slots.actions" class="actions">
      <slot name="actions" :label="priceLabel" />
    </div>
  </article>
</template>
```

### CatalogPage.vue

```vue
<script setup lang="ts">
import { ref } from 'vue'
import ProductCard from './ProductCard.vue'

const canBuy = ref(true)
const count = ref(0)
</script>

<template>
  <ProductCard title="Рюкзак" :price="2400">
    <template #default>
      <p>В корзине — {{ count }}</p>
    </template>
    <template v-if="canBuy" #actions="{ label }">
      <button type="button" @click="count++">Купить за {{ label }}</button>
    </template>
  </ProductCard>
</template>
```

Обычный слот видит `count`, потому что его разметка написана в области видимости родителя. Цена `priceLabel` вычисляется в дочернем компоненте. Чтобы родитель мог использовать её внутри `actions`, потомок передаёт параметр `label`. Это и есть слот с параметрами (scoped slot).

## Когда обёртка исчезнет

В шаблоне `$slots.actions` проверяет, передана ли функция слота. Это доступно и для Composition API, и для Options API. Если `canBuy` ложно, условие на самом `template #actions` исключает слот и обёртка `div.actions` исчезает.

Совсем другой результат получится, если слот передан всегда, а условие находится только на кнопке внутри него. Функция слота существует и обёртка может остаться пустой. Проверка `Boolean(slots.actions?.())` ненадёжна. Даже пустой массив истинен, а вызов слота вне рендера мешает корректно отслеживать зависимости. Если видимость зависит от бизнес-правила, вырази его явно в родителе.

## Два редактируемых поля

Для имени и фамилии подходит пара именованных моделей. Родитель остаётся владельцем данных, а дочерний компонент использует их в полях ввода.

### NameFields.vue

```vue
<script setup lang="ts">
const firstName = defineModel<string>('firstName', { required: true })
const lastName = defineModel<string>('lastName', { required: true })
</script>

<template>
  <label>Имя <input v-model="firstName" autocomplete="given-name"></label>
  <label>Фамилия <input v-model="lastName" autocomplete="family-name"></label>
</template>
```

### ProfilePage.vue

```vue
<script setup lang="ts">
import { ref } from 'vue'
import NameFields from './NameFields.vue'

const first = ref('Анна')
const last = ref('Орлова')
</script>

<template>
  <NameFields v-model:first-name="first" v-model:last-name="last" />
  <p>{{ first }} {{ last }}</p>
</template>
```

`defineModel` в Vue 3.4+ создаёт контракт свойства и события. Для первой модели это `firstName` и `update:firstName` со строковым значением. Не объявляй ту же пару повторно через `defineProps` и `defineEmits` в одном компоненте.

## Явная связь через computed

Если для существующего компонента уже описаны `modelValue` и событие обновления, можно соединить их вычисляемым свойством с записью. Пример для флага «Показывать подробности» открывается как `<DetailsToggle v-model="expanded" />`, где у родителя `expanded` — логический `ref`.

```vue
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const expanded = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})
</script>

<template>
  <button type="button" :aria-expanded="expanded" @click="expanded = !expanded">
    Подробности
  </button>
  <div v-if="expanded"><slot /></div>
</template>
```

Чтение возвращает актуальное значение родителя. Запись посылает событие с логическим значением. Отдельная локальная копия флага не нужна. Как выделить эту пару операций для повторного использования, показывает [[use-sync-props.ts]].

## Связанное

[[Slots & Scoped Slots]] · [[Props & One-Way Data Flow]] · [[defineModel]] · [[custom-v-model]] · [[Interview]]

[Vue о слотах](https://vuejs.org/guide/components/slots.html) · [Свойства компонентов](https://vuejs.org/guide/components/props.html) · [Именованные модели](https://vuejs.org/guide/components/v-model.html#multiple-v-model-bindings)
