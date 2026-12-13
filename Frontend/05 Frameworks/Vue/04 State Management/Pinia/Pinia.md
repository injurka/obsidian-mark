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

# Pinia

Официальный стор для Vue 3 (и Vue 2.7): хранит состояние, геттеры и действия в одном типизированном объекте, поддерживает devtools с time-travel, SSR-гидрацию, плагины и code splitting из коробки. Мутаций и вложенных модулей, как в Vuex, нет — только stores и действия.

> [!info] Актуально на декабрь 2026: Pinia 4.1.0 (2026-10-14), `@pinia/testing` 2.0.2. Ядро — Vue 3.5.47 (stable), 3.6-rc (Vapor).

Схема: стор как единственный источник состояния — действия меняют state, геттеры и шаблон читают его.

```mermaid
flowchart TD
  D["defineStore: id и state"] --> S["state, единственный источник"]
  S -->|"реактивная зависимость"| G["getters"]
  S -->|"storeToRefs"| C["Компонент"]
  G --> C
  C -->|"вызов action"| A["actions"]
  A -->|"запись или $patch"| S
```

## Что такое стор

Стор — это сущность, которая:
- держит состояние (source of truth), общее для разных веток дерева компонентов;
- отдаёт производные значения (getters / `computed`);
- инкапсулирует изменения (actions), включая асинхронные;
- не требует `inject`/`provide` и регистрируется по уникальному `id` — поэтому в devtools виден список сторов и таймлайн изменений.

Pinia не навязывает структуру приложения: один стор может быть маленьким (тема) и один — большим (корзина). Разбиение по доменам, а не по типам сущностей.

## Установка

```bash
npm i pinia
# pnpm: peer-зависимость нужно поставить явно
pnpm add pinia @vue/devtools-api
```

Pinia 4 — **ESM-only**: пакет больше не отдаёт CJS-сборку. Для Vite/Nuxt/Rollup это неважно, но в CJS-окружениях (старый Jest без ESM, webpack 4) придётся обновлять тулинг. `@vue/devtools-api` стал peer-зависимостью, а не вендорился внутрь.

```ts
// main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

const app = createApp(App)
app.use(createPinia())
app.mount('#app')
```

`createPinia()` создаёт инстанс, который хранит все сторы и `pinia.state`. В SSR инстанс создаётся **на каждый запрос** — см. [[SSR with Pinia]].

## `defineStore`

```ts
import { defineStore } from 'pinia'

// Option store: state / getters / actions
export const useCounterStore = defineStore('counter', {
  state: () => ({ count: 0 }),
  getters: {
    double: (state) => state.count * 2,
  },
  actions: {
    increment(by = 1) {
      this.count += by
    },
  },
})
```

```ts
// Setup store: обычный composable
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useCounterStore = defineStore('counter', () => {
  const count = ref(0)
  const double = computed(() => count.value * 2)
  function increment(by = 1) {
    count.value += by
  }
  return { count, double, increment }
})
```

`id` (`'counter'`) уникален и попадает в devtools и в `pinia.state`. Оба синтаксиса дают одинаковый публичный API; подробное сравнение — [[Option Stores vs Setup Stores]].

## Использование в компоненте

```vue
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useCounterStore } from '@/stores/counter'

const store = useCounterStore()

// ⚠️ деструктуризация ломает реактивность
// const { count, double } = store

// ✅ state и getters — через storeToRefs, actions — напрямую
const { count, double } = storeToRefs(store)
const { increment } = store
</script>

<template>
  <button @click="increment()">{{ count }} / {{ double }}</button>
</template>
```

`useXStore()` вызывается синхронно в `setup()`. Вне компонента (гарды роутера, плагины, тесты) нужно передать инстанс: `useCounterStore(pinia)`.

## Изменение состояния

```ts
// стор вида { count: number, step: number, history: string[], hasChanged: boolean }
// прямое изменение — работает и трекается devtools
store.count++

// частичный патч объектом: несколько полей одной записью в devtools
store.$patch({ count: 24, step: 5 })

// функциональный патч: массивы и вложенные структуры
store.$patch((state) => {
  state.history.push('count: 24')
  state.hasChanged = true
})

// сброс к initialState — только у option stores
store.$reset()
```

`store.$state = {...}` не заменяет состояние, а внутри вызывает `$patch`. Заменить состояние целиком можно только у инстанса (`pinia.state.value = {...}`) — это используется при гидрации.

> [!warning] `$reset()` есть только у option stores. В setup store его нужно писать руками: сохранить начальное значение и присвоить обратно, либо пересоздать все `ref`.

## Подписки

```ts
const unsubscribe = store.$subscribe((mutation, state) => {
  mutation.type // 'direct' | 'patch object' | 'patch function'
  mutation.storeId // 'cart'
  mutation.payload // только для 'patch object'

  localStorage.setItem('cart', JSON.stringify(state))
}, { detached: true })
```

- `$subscribe` использует `watch` под капотом, поэтому батчит изменения от `$patch` в один вызов; `flush: 'sync'` — колбэк на каждое изменение (дорого).
- По умолчанию подписка умирает вместе с компонентом; `{ detached: true }` — оставить.
- Подписаться на всё сразу: `watch(pinia.state, cb, { deep: true })`.

```ts
const stop = store.$onAction(({ name, args, after, onError }) => {
  after((result) => console.log(`${name} ok`, result))
  onError((err) => console.error(`${name} failed`, err))
})
```

`$onAction` срабатывает **до** действия, `after` — после успешного завершения (ждёт промис), `onError` — при throw/reject. Второй аргумент `true` отвязывает подписку от компонента.

## HMR

```ts
import { defineStore, acceptHMRUpdate } from 'pinia'
import { ref } from 'vue'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<{ id: string } | null>(null)
  return { user }
})

// сохраняет состояние стора при правке модуля
if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAuthStore, import.meta.hot))
}
```

Без этого Vite пересоздаст модуль и вы получите второй инстанс стора рядом со старым.

## Devtools

Pinia регистрируется в Vue Devtools автоматически: список сторов, дерево состояния, getters, таймлайн мутаций с time-travel, действия с аргументами и результатом. Установка отдельного плагина не нужна, devtools-хуки входят в пакет (в Pinia 4 через peer `@vue/devtools-api`). Профилирование рендера — [[Vue DevTools (Standalone & Vite Plugin)]].

## SSR

Сторы создаются на сервере, состояние сериализуется в HTML и восстанавливается на клиенте до первого `useStore()`. Ключевое: **инстанс Pinia на запрос**, иначе данные пользователей перемешаются. Полная схема с `devalue` и Nuxt — [[SSR with Pinia]].

## Тестирование

```ts
import { setActivePinia, createPinia } from 'pinia'

beforeEach(() => {
  setActivePinia(createPinia())
})
```

Для компонентов — `createTestingPinia()` из `@pinia/testing` с `initialState` и стаб-экшенами. Детали — [[Testing Pinia Stores]].

## Миграция с Vuex

1. Модуль Vuex → стор Pinia с тем же именем, что и namespace.
2. `state` → `state`/`ref`, `mutations` → прямые изменения в actions, `getters` → `getters`/`computed`, `actions` → `actions`.
3. `commit('mod/inc')` → `store.inc()`, `dispatch` → вызов действия, `mapState`/`mapActions` → `storeToRefs` + деструктуризация.
4. `rootState`/`rootGetters` → импорт другого стора внутри действия.

Полная таблица соответствий и стратегия для старого кода — [[Vuex (Legacy Archive)]].

## Типизация, размер, ограничения

- Типы выводятся из `state`/`ref` — отдельные интерфейсы нужны редко; для сложных случаев `defineStore` принимает generic.
- Пакет небольшой и без сторонних зависимостей, кроме Vue; ESM + tree-shaking. Сторы живут на инстанс приложения: два `createPinia()` в одном окне дадут два независимых набора сторов.
- Pinia — не кэш запросов: `loading`/`error`/`stale` руками писать не нужно, для этого есть [[Pinia Colada (Official Async State)]].

## Пример: корзина

```ts
// stores/cart.ts
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export interface CartItem {
  id: string
  title: string
  price: number
  qty: number
}

export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>([])
  const isCheckingOut = ref(false)

  const count = computed(() => items.value.reduce((n, i) => n + i.qty, 0))
  const total = computed(() => items.value.reduce((s, i) => s + i.price * i.qty, 0))

  function add(item: Omit<CartItem, 'qty'>, qty = 1) {
    const existing = items.value.find((i) => i.id === item.id)
    if (existing) existing.qty += qty
    else items.value.push({ ...item, qty })
  }

  async function checkout() {
    isCheckingOut.value = true
    try {
      await api.post('/orders', { items: items.value })
      items.value = []
    } finally {
      isCheckingOut.value = false
    }
  }

  return { items, isCheckingOut, count, total, add, checkout }
})
```

## Практика

**Упражнение.** Собери стор корзины, который переживает перезагрузку страницы и не теряет реактивность в компоненте. — 30 минут.

**Шаги:**
1. Создай setup store `cart` (`items`, `isCheckingOut`), вычисляемые `count`/`total` и действия `add`, `remove`, `checkout`; `$reset` реализуй вручную через сохранённый снимок начального состояния.
2. Подключи стор в `CartBadge.vue`: state и getters получи через `storeToRefs`, действия деструктурируй напрямую.
3. Добавь `store.$subscribe` с `{ detached: true }`, который пишет `items` в `localStorage`; при создании стора восстанавливай данные и проверяй, что битый JSON не роняет приложение.
4. Вызови `$patch` объектом для смены `isCheckingOut` и `items` одной записью, затем `$patch(fn)` для `push` нового товара — сравни количество мутаций в DevTools.
5. Добавь `acceptHMRUpdate`, измени файл стора при запущенном dev-сервере и убедись, что состояние не сбросилось.

**Критерий готовности:**
- После перезагрузки в корзине те же позиции, а `count`/`total` совпадают.
- В компоненте нет `const { count } = store`; счётчик обновляется после `add`.
- `$patch(fn)` добавляет товар и не заменяет массив целиком.

**Вопросы для самопроверки.**
1. **Базовый.** Почему `const { count } = store` перестаёт обновлять шаблон?
   <details><summary>Ответ</summary>Деструктуризация читает значение через прокси один раз и сохраняет его в обычную переменную; реактивная связь с хранилищем теряется. Для state и getters используют `storeToRefs`, действия можно деструктурировать напрямую.</details>
2. **Средний.** Чем `$patch` с объектом отличается от `$patch` с функцией?
   <details><summary>Ответ</summary>Объект делает поверхностное слияние и заменяет массивы целиком, поэтому `push` через него не сработает. Функция получает `state` и подходит для массивов и вложенных изменений; обе формы дают одну запись в DevTools.</details>
3. **Продвинутый.** Почему `$reset()` нет в setup store и как его корректно заменить?
   <details><summary>Ответ</summary>Setup store не хранит фабрику начального состояния: `ref` создаются в замыкании. Нужно сохранить снимок начальных значений при создании и присвоить его обратно (или пересоздать все `ref`), иначе сброс затронет только часть полей.</details>

## Связанное

- [[Option Stores vs Setup Stores]]
- [[State, Getters & Actions]]
- [[Store Plugins]]
- [[SSR with Pinia]]
- [[Testing Pinia Stores]]
