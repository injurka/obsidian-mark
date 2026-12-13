---
type: note
tags:
  - vue/state
  - vue/state/pinia
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Pinia: `defineStore`

`defineStore` — это основная функция в Pinia для создания глобальных хранилищ (сторов). Стор позволяет компонентам разделять состояние (state), вычисляемые свойства (getters) и методы (actions) в реактивной и строго типизированной манере.

`defineStore` принимает два аргумента:
1. `id` (строка) — Уникальный идентификатор стора, необходим Pinia для подключения стора к DevTools.
2. `options` (объект) или `setup` (функция).

Схема: три части стора и направление изменений между ними — action меняет state, getter его выводит, шаблон читает оба.

```mermaid
flowchart TD
  D["defineStore"] --> S["state: ref и reactive"]
  D --> G["getters: computed"]
  D --> A["actions: функции"]
  S -->|"трекается"| G
  S --> T["Шаблон читает state"]
  G --> T
  T -->|"событие вызывает"| A
  A -->|"мутирует"| S
```

## Два синтаксиса `defineStore`

### 1. Options Store (Схож с Vuex / Options API)

Подходит для простой и понятной структуры. Данные разделены на `state`, `getters` и `actions`.

```javascript
import { defineStore } from 'pinia'

export const useCounterStore = defineStore('counter', {
  // 1. State: функция, возвращающая начальное состояние
  state: () => ({
    count: 0,
    name: 'Eduardo'
  }),
  // 2. Getters: эквивалент computed свойств (принимают state)
  getters: {
    doubleCount: (state) => state.count * 2,
  },
  // 3. Actions: методы для изменения state (могут быть асинхронными)
  actions: {
    increment() {
      this.count++
    },
    async fetchUser() {
      // Поддерживает async/await
    }
  }
})
```

### 2. Setup Store (Composition API)

Обеспечивает большую гибкость. Подходит, если вы уже привыкли к `<script setup>` и хотите использовать `watch` или инжектировать глобальные сервисы.

```javascript
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useCounterStore = defineStore('counter', () => {
  // state (реактивные данные)
  const count = ref(0)
  const name = ref('Eduardo')

  // getters (computed свойства)
  const doubleCount = computed(() => count.value * 2)

  // actions (функции)
  function increment() {
    count.value++
  }

  // Обязательно вернуть все, что должно быть доступно
  return { count, name, doubleCount, increment }
})
```

## Использование в компоненте

```javascript
import { useCounterStore } from '@/stores/counter'
// Вызывайте store внутри setup() или <script setup>
const store = useCounterStore()

store.increment() // Вызов action
console.log(store.doubleCount) // Чтение getter
```

## Практика

**Упражнение.** Переведи option store счётчика на setup store, сохранив публичный API, и добавь getter с параметром. — 25–35 минут.

**Шаги:**
1. Возьми option store `counter` из раздела выше: `count`, `name`, `doubleCount`, `increment`.
2. Перепиши его на `defineStore('counter', () => { ... })` через `ref`/`computed`; верни из функции всё, что должно быть доступно снаружи.
3. Добавь getter `multiplied(by: number)` в обеих версиях: в option store — через `this`, в setup store — обычной функцией; типизируй возвращаемое значение.
4. Добавь действие `incrementTwice`, которое дважды вызывает `increment`, и проверь, что `this` в option store указывает на стор.
5. В компоненте прочитай state и getter через `storeToRefs`, параметризованный getter вызови как функцию; сверь список полей в DevTools.

**Критерий готовности:**
- Публичный API обеих версий совпадает: `count`, `name`, `doubleCount`, `multiplied`, `increment`, `incrementTwice`.
- `store.multiplied(3)` возвращает число, а не `undefined`.
- Setup store не содержит забытых `ref`/действий, не попавших в `return`.

**Вопросы для самопроверки.**
1. **Базовый.** Как в option store один getter ссылается на другой?
   <details><summary>Ответ</summary>Через `this`: например, `triple() { return this.doubleCount + this.count }`. TypeScript требует явно указать возвращаемый тип, иначе вывод `this` зацикливается.</details>
2. **Средний.** Что будет, если не вернуть `ref` или действие из setup store?
   <details><summary>Ответ</summary>Они останутся во внутреннем замыкании и не попадут в публичный API стора, DevTools и шаблон. Setup store обязан вернуть все state, getters и actions, которые нужны снаружи.</details>
3. **Продвинутый.** Почему getter с аргументом теряет кэширование `computed`?
   <details><summary>Ответ</summary>Такой getter возвращает функцию, а `computed` кэширует только собственное вычисление — результат вызова функции пересчитывается каждый раз. Тяжёлое вычисление лучше держать в обычном `computed`, а параметр передавать в отдельную мемоизированную функцию.</details>

## Связанное

- [[Pinia]]
- [[Option Stores vs Setup Stores]]
- [[Store Plugins]]
- [[Testing Pinia Stores]]
