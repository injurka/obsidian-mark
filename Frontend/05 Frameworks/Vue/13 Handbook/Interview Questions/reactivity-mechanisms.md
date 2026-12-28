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

# Реактивность Vue 3 и момент обновления DOM

После нажатия кнопки количество товаров уже изменилось, а чтение `textContent` в том же обработчике ещё возвращает прежнее число. Чтобы объяснить это расхождение, разделим изменение состояния, вычисление производного значения и обновление DOM.

## Что запоминает Vue

`reactive(obj)` создаёт прокси объекта. Когда код рендеринга читает свойство, Vue связывает этот доступ с текущим реактивным эффектом. Обычный `ref` отслеживает чтение и запись через свойство `.value`. Если внутри `ref` лежит обычный объект, он тоже может быть преобразован в реактивный объект.

Схема связывает чтение реактивного значения с обновлением компонента.

```mermaid
flowchart TD
  A["Чтение в шаблоне или computed"] --> B{"Как получено значение?"}
  B --> C["reactive · доступ к свойству Proxy"]
  B --> D["ref · геттер value"]
  C --> E["Отслеживание зависимости"]
  D --> E
  E --> F["Изменение связанного значения"]
  F --> G["Зависимые вычисления требуют проверки"]
  G --> H["Vue планирует обновление компонента"]
  H --> I["Обновление DOM"]
  I --> J["Продолжение после await nextTick"]
```

Слова `track` и `trigger` описывают отслеживание чтения и уведомление при изменении. Упрощённая схема показывает путь обновления компонента. У синхронного наблюдателя и ленивого вычисления `computed` другие правила запуска. Сам `nextTick` позволяет дождаться уже запланированного обновления.

## Счётчик и сумма в Composition API

```vue
<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'

const count = ref(0)
const total = computed(() => count.value * 2400)
const counter = useTemplateRef<HTMLSpanElement>('counter')

async function addPair() {
  count.value++
  count.value++
  console.log(count.value, total.value, counter.value?.textContent)
  await nextTick()
  console.log(counter.value?.textContent)
}
</script>

<template>
  <button type="button" @click="addPair">Добавить два товара</button>
  <p>Количество — <span ref="counter">{{ count }}</span></p>
  <p>Сумма — {{ total }} ₽</p>
</template>
```

При первом нажатии счётчик уже равен `2`, сумма равна `4800`, а текст в DOM ещё равен `"0"`. После `await nextTick()` текст равен `"2"`. Две записи в одном синхронном обработчике обычно дают одно обновление компонента. Для расчёта стоимости достаточно исходного состояния. Обращение к DOM здесь служит для наблюдения.

`useTemplateRef` доступен в Vue 3.5. В Options API аналогичный момент можно дождаться через `await this.$nextTick()` и затем прочитать `this.$refs.counter`. Ни один из этих вызовов не обещает завершения сетевого запроса или показа нового кадра браузером.

## Порядок Promise и порядок обновлений Vue

```ts
async function trace() {
  console.log(1)
  Promise.resolve(2).then(value => console.log(value))
  console.log(3)
}

void trace()
```

Даже у выполненного промиса обработчик `then` отложен. Этот вызов печатает `1, 3, 2`. Для последовательности `1, 2, 3` достаточно одного ожидания результата.

```ts
async function traceSequentially() {
  console.log(1)
  const value = await Promise.resolve(2)
  console.log(value)
  console.log(3)
}

void traceSequentially()
```

В Options API та же последовательность работает внутри метода или `async created()`. Возвращённый хуком промис не служит барьером для монтирования компонента. Если интерфейс зависит от ответа, явно отобрази загрузку, ошибку и готовые данные.

## Геттер Pinia на основе другого геттера

```ts
import { defineStore } from 'pinia'

export const useCounterStore = defineStore('counter', {
  state: () => ({ count: 2 }),
  getters: {
    doubleCount: state => state.count * 2,
    doublePlusOne(): number {
      return this.doubleCount + 1
    }
  }
})
```

`state` возвращает объект, `doubleCount` получает его аргументом. Обычный метод `doublePlusOne` обращается к геттеру через `this`. В таком варианте явный тип результата помогает TypeScript вывести тип хранилища. При исходном `count = 2` получаются `4` и `5`. После изменения количества до `3` при чтении получим `6` и `7`.

## Связанное

[[Reactivity in Depth]] · [[Reactivity System]] · [[nextTick()]] · [[Reactivity vs Virtual DOM Lifecycle]] · [[State, Getters & Actions]] · [[Interview]]

[Vue о реактивности](https://vuejs.org/guide/extras/reactivity-in-depth.html) · [Vue о nextTick](https://vuejs.org/api/general.html#nexttick) · [Геттеры Pinia](https://pinia.vuejs.org/core-concepts/getters.html)
