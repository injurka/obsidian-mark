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

# Жизненный цикл родителя и потомка в Vue 3

В каталоге родитель показывает количество товаров, а дочерний компонент выводит сумму. Когда покупатель добавляет товар, меняются оба элемента. Порядок хуков можно проследить на двух синхронных компонентах без `Suspense` и `KeepAlive`.

## От первого отображения до обновления

Схема показывает первое монтирование и одно обновление общего значения.

```mermaid
sequenceDiagram
  participant P as CartPage
  participant C as CartTotal
  P->>P: setup и onBeforeMount
  P->>C: Создание компонента с count = 1
  C->>C: setup и onBeforeMount
  C-->>P: onMounted потомка
  P->>P: onMounted родителя
  Note over P,C: Нажатие кнопки
  P->>P: onBeforeUpdate
  P->>C: Новое значение count = 2
  C->>C: onBeforeUpdate и обновление DOM
  C-->>P: onUpdated потомка
  P->>P: onUpdated родителя
```

### CartPage.vue

```vue
<script setup lang="ts">
import { onBeforeMount, onMounted, onBeforeUpdate, onUpdated, ref } from 'vue'
import CartTotal from './CartTotal.vue'

const count = ref(1)
console.log('page setup')
onBeforeMount(() => console.log('page beforeMount'))
onMounted(() => console.log('page mounted'))
onBeforeUpdate(() => console.log('page beforeUpdate'))
onUpdated(() => console.log('page updated'))
</script>

<template>
  <button type="button" @click="count++">Добавить товар</button>
  <p>Количество — {{ count }}</p>
  <CartTotal :count="count" />
</template>
```

### CartTotal.vue

```vue
<script setup lang="ts">
import { onBeforeMount, onMounted, onBeforeUpdate, onUpdated } from 'vue'

defineProps<{ count: number }>()
console.log('total setup')
onBeforeMount(() => console.log('total beforeMount'))
onMounted(() => console.log('total mounted'))
onBeforeUpdate(() => console.log('total beforeUpdate'))
onUpdated(() => console.log('total updated'))
</script>

<template>
  <p>Сумма — {{ count * 2400 }} ₽</p>
</template>
```

При первом отображении родитель начинает монтирование раньше дочернего компонента. Хук `onMounted` родителя вызывается после монтирования синхронных потомков. При нажатии сумма меняется с 2 400 до 4 800 ₽. Для этого обновления журнал выглядит так.

```text
page beforeUpdate
total beforeUpdate
total updated
page updated
```

Хуки обновления вызываются у компонентов, которым действительно потребовалось обновиться. Если меняется только локальное состояние дочернего компонента, у родителя может не быть такого цикла. Для чтения результата одной конкретной записи используй [[nextTick()]]. Изменение того же состояния в `onUpdated` способно вызвать повторные обновления.

## Скрытие и удаление

| Действие | Что происходит с дочерним компонентом |
| --- | --- |
| `v-show` становится ложным | Элемент остаётся в DOM с изменённым `display`. Экземпляр и локальные данные сохраняются |
| `v-if` становится ложным | При обычном рендеринге экземпляр размонтируется и вызываются хуки очистки |
| `v-if` снова становится истинным | Создаётся новый экземпляр, его `setup` и хуки монтирования выполняются заново |

При серверном рендеринге `setup` может выполняться на сервере. Хуки монтирования и обновления DOM там не вызываются. Для особенностей гидратации см. [[Server-Side Lifecycle (SSR)]].

## Почему условие на том же элементе не видит переменную цикла

В Vue 3 `v-if` имеет более высокий приоритет, чем `v-for` на том же узле. У записи `<li v-for="item in items" v-if="item.inStock">` переменная `item` из цикла ещё недоступна в условии. Для фильтрации удобнее отдельное вычисляемое значение.

```vue
<script setup lang="ts">
import { computed } from 'vue'

type Item = { id: number; title: string; inStock: boolean }
const props = defineProps<{ items: Item[]; expanded: boolean }>()
const available = computed(() => props.items.filter(item => item.inStock))
</script>

<template>
  <ul v-if="expanded">
    <li v-for="item in available" :key="item.id">{{ item.title }}</li>
  </ul>
</template>
```

Если для каждого товара требуется собственная ветка, перенеси `v-for` и `:key` на внешний `template`, оставив `v-if` внутри. Условие всего списка, как в примере, ставят на контейнер.

Правило двух структурных директив не задаёт универсального порядка для `v-bind`, `v-on`, `v-model` и `v-show`. Они решают разные задачи при компиляции шаблона и обновлении элемента.

## Связанное

[[Lifecycle Hooks]] · [[Directive Priority]] · [[structural directives v if v for]] · [[Built-in Directives]] · [[Interview]]

[Vue о жизненном цикле](https://vuejs.org/api/composition-api-lifecycle.html) · [Vue о сочетании v-for и v-if](https://vuejs.org/guide/essentials/list.html#v-for-with-v-if) · [Условный рендеринг](https://vuejs.org/guide/essentials/conditional.html)
