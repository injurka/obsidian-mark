---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/watchers
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# watch

`watch` запускает побочный эффект при изменении выбранного источника. Например, при смене товара нужно запросить его характеристики. Если достаточно вычислить сумму корзины, используйте [[computed]].

## Первый пример

При каждом клике меняется `count`. В истории видны предыдущее и новое значения. Попробуйте увеличить счётчик дважды внутри одного обработчика и сравните количество записей.

```vue
<script setup lang="ts">
import { ref, watch } from 'vue'

const count = ref(0)
const history = ref<string[]>([])

watch(count, (value, previous) => {
  history.value.push(`${previous} → ${value}`)
})
</script>

<template>
  <button @click="count++">Добавить · {{ count }}</button>
  <p>{{ history.join(', ') }}</p>
</template>
```

По умолчанию Vue объединяет синхронные изменения. Если дважды увеличить счётчик за один клик, первая запись будет `0 → 2`.

## Как выбрать источник

```ts
import { reactive, ref, watch } from 'vue'

const state = reactive({ user: { city: 'Москва' } })
const page = ref(1)
const log = (value: unknown) => console.log(value)

watch(() => state.user.city, log)      // значение конкретного поля
watch(state.user, log)                 // мутации исходного объекта, неявно deep
watch(() => state.user, log)           // замена объекта
watch(() => state.user, log, { deep: true }) // замена и вложенные изменения
watch([page, () => state.user.city], log)    // пара [номер страницы, город]

state.user.city = 'Тула'
```

В этом примере сработают все подписки, кроме третьей. Если заменить `state.user` целиком, вторая останется привязана к старому объекту. Передача `state.user.city` напрямую передаст строку, поэтому для поля нужен геттер.

Для `ref({ city: 'Москва' })` прямое наблюдение за ref по умолчанию реагирует на замену `.value`. Чтобы отследить город, передайте `() => user.value.city`. Стоимость обхода и ограничение глубины в Vue 3.5 разобраны в [[Deep & Immediate Watchers]].

## Когда сработает колбэк

- `immediate: true` запускает первую обработку при создании подписки. Для одного источника предыдущее значение тогда равно `undefined`.
- `flush: 'pre'` действует по умолчанию. При обновлении DOM текущего компонента ещё содержит прежние данные.
- `flush: 'post'` подходит для измерения уже обновлённого DOM.
- `flush: 'sync'` выполняет обработчик на каждое изменение без объединения. Избегайте этого режима при массовых мутациях массива.

Схема: выбор источника watch и режима flush.

```mermaid
flowchart TD
  A["Что отслеживаем?"] --> B{"Один ref или computed?"}
  B -->|"да"| C["watch(source, cb)"]
  B -->|"нет"| D{"Несколько источников?"}
  D -->|"да"| E["watch([a, b], cb): массивы значений"]
  D -->|"нет"| F{"Одно поле объекта?"}
  F -->|"да"| G["watch(() => obj.field, cb)"]
  F -->|"reactive-объект"| H["watch(obj, cb): глубокая неявно"]
  C --> I{"Режим обработки"}
  E --> I
  G --> I
  H --> I
  I -->|"сразу"| J["immediate: true"]
  I -->|"до рендера"| K["flush: 'pre', по умолчанию"]
  I -->|"после рендера"| L["flush: 'post'"]
  I -->|"синхронно"| M["flush: 'sync'"]
```

## Как отменить устаревший запрос

Регистрируйте очистку до первого `await`. При смене товара Vue вызовет её перед следующим запуском. Обработайте отмену отдельно, чтобы она не появлялась в интерфейсе как ошибка.

```ts
import { ref, watch } from 'vue'

const productId = ref(1)
const product = ref<unknown>()
const error = ref('')

watch(productId, async (id, _, onCleanup) => {
  const request = new AbortController()
  onCleanup(() => request.abort())
  error.value = ''
  product.value = undefined
  try {
    const response = await fetch(`/api/products/${id}`, { signal: request.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const result = await response.json()
    if (!request.signal.aborted) product.value = result
  } catch (reason) {
    if (!request.signal.aborted) error.value = String(reason)
  }
}, { immediate: true })
```

[Документация Vue о наблюдателях](https://vuejs.org/guide/essentials/watchers.html)

## Связанное

- [[watchEffect]]
- [[Deep & Immediate Watchers]]
- [[Cleanup & onWatcherCleanup]]
- [[Reactivity in Depth]]
