---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/system
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# ref & shallowRef

`ref` хранит значение и сообщает Vue о его изменениях. В скрипте обращайтесь к `.value`. В шаблоне верхнеуровневый ref разворачивается автоматически.

## Счётчик

```vue
<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <button @click="count++">В корзине {{ count }}</button>
</template>
```

Для объекта `ref({ count: 0 })` Vue отслеживает и запись в `cart.value.count`. У `shallowRef` реактивна только замена `.value`. Это удобно, когда данные поступают готовыми снимками.

```ts
import { shallowRef } from 'vue'

const cart = shallowRef({ count: 0 })
cart.value = { ...cart.value, count: cart.value.count + 1 }
console.log(cart.value.count)
```

## Как представить себе подписку

В учебной модели ниже используется Proxy. В Vue 3.5 сам ref устроен через геттер и сеттер класса `RefImpl`. Подробности — в [[ref vs reactive internals]].

```typescript
type Ref<T> = {
  value: T;
};

function ref<T>(value: T): Ref<T> {
  const wrapper: Ref<T> = {
    value
  };

  return new Proxy(wrapper, {
    get(target, key) {
      if (key === 'value') {
        // Здесь могла бы быть логика отслеживания зависимостей
        // track(target, 'value');
        console.log('Getting value');
      }
      return target[key as keyof Ref<T>];
    },
    set(target, key, newValue) {
      if (key === 'value') {
        // Здесь могла бы быть логика уведомления об изменениях
        // trigger(target, 'value');
        console.log('Setting value');
        target[key as keyof Ref<T>] = newValue;
      }
      return true;
    }
  });
}

// Пример использования
const count = ref(0);
console.log(count.value); // Вывод: Getting value, 0
count.value = 1; // Вывод: Setting value
console.log(count.value); // Вывод: Getting value, 1
```

В этом примере:

1. Мы определяем тип `Ref<T>`, который представляет объект с одним свойством `value`.
2. Функция `ref<T>(value: T): Ref<T>` создает объект `wrapper` с типом `Ref<T>` и возвращает Proxy для этого объекта.
3. В обработчиках `get` и `set` Proxy мы добавляем логику для отслеживания доступа и изменения значения `value`.


---

**shallowRef** можно использовать для оптимизации реактивности вашего приложения *Vue*. Как вы уже догадались, `shallowRef` - это неглубокая версия **ref()**.

```vue
<script setup lang="ts">
import { shallowRef } from 'vue'

const state = shallowRef({
  count: 0,
})
</script>

<template>
  <span>Count: {{ state.count }}</span>
</template>
```

> Нет реакции при изменении
> 
```vue
<script setup lang="ts">
import { shallowRef, watch } from 'vue'

const state = shallowRef({
  count: 0,
})

const increment = () => {
  state.value.count = 2 // ⚠️ doesn't trigger change (watcher & UI update)
}

watch(state, (newState) => {
  console.log('new state', newState)
})
</script>

<template>
  <span>Count: {{ state.count }}</span>
  <button @click="increment">Increment count</button>
</template>
```

> [!WARNING] Важно
> При нажатии на кнопку «Увеличить счет» счетчик в пользовательском интерфейсе не обновляется и наблюдатель не запускается.

В отличие от `ref()`, внутреннее значение неглубокой ссылки хранится и раскрывается как есть, и не будет сделано глубоко реактивным. Реактивным является только доступ к `.value`.

Реактивность корректно срабатывает, если мы передаем полностью новое значение в свойство `.value`:

```vue
<script setup lang="ts">
import { shallowRef, watch } from 'vue'

const state = shallowRef({
  count: 0,
})

const setNewValue = () => {
  state.value = { count: 2 } // triggers change
}

watch(state, (newState) => {
  console.log('new state', newState)
})
</script>

<template>
  <span>Count: {{ state.count }}</span>
  <button @click="setNewValue">Set new .value</button>
</template>
```

`shallowRef()` обычно используется для оптимизации производительности больших структур данных или интеграции с внешними системами управления состоянием.

Схема: где заканчивается реактивность у ref и shallowRef.

```mermaid
flowchart TD
  A["Значение"] --> B{"Это примитив?"}
  B -->|"да"| R["ref: реактивен .value"]
  B -->|"нет"| C{"Глубокая вложенность?"}
  C -->|"да"| R
  C -->|"нет"| S["shallowRef: реактивна только замена .value"]
  R --> W["Мутация state.value.count++"]
  W --> T1["trigger и перерисовка"]
  S --> W2["Мутация вложенного поля: тишина"]
  W2 --> F["Нужно обновить: новый объект или triggerRef"]
  S --> N["Замена .value = новый объект: trigger"]
  R --> N
```

## Практика

**Упражнение.** Замерить, где заканчивается реактивность `shallowRef`, и починить «молчащую» мутацию — 30 минут.

1. Соберите компонент-список на 10 000 элементов: `const rows = ref(payload)` и счётчик рендеров через `onUpdated(() => renders++)`. Запишите число рендеров и время первого монтирования.
2. Замените на `shallowRef(payload)` и мутируйте `rows.value[0].title` из кнопки. Зафиксируйте: рендеров 0, `watch(rows, ...)` молчит.
3. Почините двумя способами: `triggerRef(rows)` сразу после мутации и замена `.value` новым массивом (`rows.value = [...rows.value]`). Сравните количество рендеров.
4. Добавьте `watch(rows, cb, { deep: true })` и проверьте, ловит ли он вложенную мутацию у `shallowRef` — объясните результат.

**Критерий готовности:**
- После вложенной мутации под `shallowRef` — ровно 0 перерисовок и 0 вызовов вотчера; после `triggerRef` — ровно 1.
- Замена `.value` триггерит и рендер, и вотчер без `deep`.

**Вопросы для самопроверки.**
1. Чем `shallowRef` отличается от `ref` по глубине отслеживания?
   <details><summary>Ответ</summary>`ref` глубоко оборачивает объект в `reactive`-прокси, `shallowRef` трекает только чтение и запись `.value`, а внутреннее значение хранит как есть, без обёртки.</details>
2. Почему `ref` на большом массиве может оказаться дороже, чем кажется, если проксирование ленивое?
   <details><summary>Ответ</summary>Прокси создаётся по требованию, но каждое чтение вложенного свойства идёт через прокси и вызывает `track`: при рендере списка это тысячи подписок в dep-множествах. Для неизменяемых данных дешевле `shallowRef` плюс замена ссылки.</details>
3. Сработает ли `watch(rows, cb, { deep: true })` на вложенной мутации `shallowRef`?
   <details><summary>Ответ</summary>Нет. `deep` заставляет `traverse` читать сырой объект, а не прокси, поэтому `track` не вызывается. Помогают `triggerRef`, замена `.value` или `ref` вместо `shallowRef`.</details>

## Источники
- [vue tips](https://mokkapps.de/vue-tips/optimize-performance-using-shallow-ref)
