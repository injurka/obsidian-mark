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

# Option Stores vs Setup Stores

`defineStore` принимает либо объект с `state`/`getters`/`actions`, либо функцию в стиле composable. Публичный API стора одинаковый — различаются способ описания, доступ к `this`, поведение `$reset` и то, насколько легко переиспользовать композаблы внутри стора.

> [!info] Актуально на декабрь 2026: Pinia 4.1.0. Оба синтаксиса поддерживаются, API не менялся с 2.x.

## Один и тот же стор в двух стилях

```ts
// Option store
import { defineStore } from 'pinia'

interface Todo {
  id: number
  title: string
  done: boolean
}

export const useTodosStore = defineStore('todos', {
  state: () => ({
    items: [] as Todo[],
    filter: 'all' as 'all' | 'done' | 'active',
  }),
  getters: {
    visible(state): Todo[] {
      if (state.filter === 'active') return state.items.filter((t) => !t.done)
      if (state.filter === 'done') return state.items.filter((t) => t.done)
      return state.items
    },
    remaining(): number {
      return this.visible.filter((t) => !t.done).length // this доступен
    },
  },
  actions: {
    add(title: string) {
      this.items.push({ id: Date.now(), title, done: false })
    },
    toggle(id: number) {
      const todo = this.items.find((t) => t.id === id)
      if (todo) todo.done = !todo.done
    },
  },
})
```

```ts
// Setup store
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export const useTodosStore = defineStore('todos', () => {
  const items = ref<Todo[]>([])
  const filter = ref<'all' | 'done' | 'active'>('all')

  const visible = computed(() => {
    if (filter.value === 'active') return items.value.filter((t) => !t.done)
    if (filter.value === 'done') return items.value.filter((t) => t.done)
    return items.value
  })
  const remaining = computed(() => visible.value.filter((t) => !t.done).length)

  function add(title: string) {
    items.value.push({ id: Date.now(), title, done: false })
  }
  function toggle(id: number) {
    const todo = items.value.find((t) => t.id === id)
    if (todo) todo.done = !todo.done
  }

  return { items, filter, visible, remaining, add, toggle }
})
```

Правило соответствия: `ref` → state, `computed` → getter, функция → action. Всё, что не вернули из setup-функции, для потребителя не существует.

## Таблица отличий

| Критерий | Option store | Setup store |
|---|---|---|
| Форма | объект `{ state, getters, actions }` | функция, возвращающая объекты |
| Состояние | `state: () => ({})` | `ref` / `reactive` |
| Геттеры | объект функций, первый аргумент — `state` | `computed` |
| Действия | методы, `this` = стор | обычные функции |
| `this` | ✅ есть | ❌ нет |
| `$reset()` | ✅ встроен | ❌ нужен свой |
| Приватное состояние | ❌ всё в `state` | ✅ не вернули — недоступно снаружи |
| Композаблы внутри (`useRouter`, `inject`, `watch`) | ⚠️ только через `setup`-опцию неудобно | ✅ напрямую |
| Типизация геттеров с `this` | нужен явный return type | выводится из `computed` |
| Читаемость при большой логике | средняя | высокая (обычный TS-код) |
| Похожесть на Vuex | высокая (порог миграции ниже) | низкая |

## Геттеры: `computed` vs getters

В option store геттер получает `state` первым аргументом. Если внутри используется `this`, TypeScript не выведет тип — нужна аннотация возвращаемого значения.

```ts
getters: {
  // ❌ TS выведет any, потому что this не типизирован в момент вывода
  doubleCount() {
    return this.count * 2
  },
  // ✅ явный тип
  doubleCount(): number {
    return this.count * 2
  },
}
```

В setup store такой проблемы нет: `computed` выводит тип из тела. Геттер, принимающий аргумент, в setup store — это функция, возвращающая `computed`:

```ts
// option
getters: {
  byId: (state) => (id: number) => state.items.find((i) => i.id === id),
}

// setup
const byId = computed(() => (id: number) => items.value.find((i) => i.id === id))
```

## Действия

```ts
// option: this указывает на стор, стрелочные функции не работают
actions: {
  async load() {
    this.items = await api.getTodos() // ✅
  },
}
```

```ts
// setup: обычные функции, всё через замыкание
async function load() {
  items.value = await api.getTodos()
}
```

В setup store действие может вызывать другое действие напрямую по имени — но помните: при тестировании со `stubActions` такой внутренний вызов не будет подменён стабом (см. [[Testing Pinia Stores]]).

## Композиция сторов

Оба стиля позволяют использовать один стор внутри другого. В option store — через `this` или импорт, в setup — обычный вызов `useXStore()`.

```ts
// setup store, зависящий от другого стора
export const useCheckoutStore = defineStore('checkout', () => {
  const cart = useCartStore()
  const user = useAuthStore()

  const canPay = computed(() => !cart.isEmpty && user.isLoggedIn)

  async function pay() {
    if (!canPay.value) return
    await api.post('/orders', { items: cart.items, userId: user.user?.id })
    cart.clear()
  }

  return { canPay, pay }
})
```

Циклическая зависимость двух сторов, которые читают состояние друг друга прямо в теле setup-функции, даст бесконечный цикл. Разрывают её ленивым вызовом внутри действия или `computed`.

## Когда что выбирать

Схема: выбор стиля стора по задачам, которые он должен решать.

```mermaid
flowchart TD
  Q{"Что важнее в проекте?"}
  Q -->|"миграция с Vuex"| O["Option store"]
  Q -->|"встроенный $reset"| O
  Q -->|"плоский CRUD"| O
  Q -->|"композаблы внутри"| S["Setup store"]
  Q -->|"приватные ref"| S
  Q -->|"вотчеры и отмена"| S
  O --> API["Одинаковый публичный API"]
  S --> API
```

**Option store**, если:
- команда мигрирует с Vuex и нужен минимальный порог;
- стор плоский: данные + простые геттеры + CRUD-действия;
- нужен встроенный `$reset()` без лишнего кода;
- важна декларативность и единый вид всех сторов в проекте.

**Setup store**, если:
- внутри нужны композаблы (`useRouter`, `useI18n`, `inject`);
- логика сложная: вотчеры, подписки, отмена запросов, `effectScope`;
- нужно скрыть внутренние `ref` (не возвращать их);
- команда пишет на Composition API и не хочет переключать стиль между компонентом и стором.

На практике в одном проекте допустимо смешивать: option — для простых справочников, setup — для сложных доменов. Главное — зафиксировать правило в конвенциях.

## Частые ошибки

- **Забыли вернуть поле из setup store** — оно существует в замыкании, но `store.field` будет `undefined`, а devtools его не покажет.
- **Деструктуризация стора** без `storeToRefs` — теряется реактивность (касается обоих стилей).
- **`this` в стрелочной функции** option-действия — указывает не на стор.
- **`$reset()` в setup store** — молча ничего не делает; пишите свой:
  ```ts
  function $reset() {
    items.value = []
    filter.value = 'all'
  }
  ```
- **`reactive`-объект как единственное состояние** setup store — `storeToRefs` не развернёт вложенные ключи; предпочитайте `ref`.

## Связанное

- [[Pinia]]
- [[State, Getters & Actions]]
- [[Store Plugins]]
- [[Testing Pinia Stores]]
- [[Vuex (Legacy Archive)]]

---

Первоисточник: [[pinia.pdf|документация Pinia (PDF)]].
