---
type: note
tags:
  - vue/state
  - vue/state/external
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Nanostores

Менеджер состояния из множества мелких атомарных сторов: каждый атом — самостоятельный объект с `get`/`set`/`subscribe`, без единого дерева и без провайдера. Идея противоположна Pinia: не «один стор приложения», а «сколько нужно маленьких сторов, столько и делаем». Пакет от Evil Martians, 351–844 байта в сжатом виде, ноль зависимостей.

> [!info] Актуально на декабрь 2026: nanostores 1.5.5, `@nanostores/vue` 1.1.0. Работает с Vue 3.5/3.6, React, Svelte, Solid, Preact, Lit, Angular и без фреймворка.

## Идея

```ts
import { atom } from 'nanostores'

// один атом = одно значение (или маленький объект)
export const $count = atom(0)

$count.get() // 0
$count.set(1) // прямое изменение, без мутаций и экшенов
$count.subscribe((value) => console.log(value)) // возвращает unbind
```

Всё остальное — композиция атомов: `computed` выводит значение, `action` группирует изменение с логикой, `map` даёт набор ключей. Сторы не регистрируются ни в каком инстансе, поэтому их можно импортировать в любой модуль, включая не-Vue код.

## Установка

```bash
npm i nanostores @nanostores/vue
```

```ts
// main.ts — панель с значениями атомов в Vue Devtools (только dev)
import { createApp } from 'vue'
import { devtools } from '@nanostores/vue/devtools'
import { $count, $user } from '@/stores'

const app = createApp(App)
if (import.meta.env.DEV) devtools(app, { count: $count, user: $user })
app.mount('#app')
```

## Атомы, карты, производные

```ts
// stores/counter.ts
import { atom, computed, action, batched } from 'nanostores'

export const $count = atom(0)
export const $step = atom(1)

export const $double = computed([$count], (count) => count * 2)

export const increment = action($count, 'increment', (store) => {
  store.set(store.get() + $step.get())
})

export const reset = action($count, 'reset', (store) => {
  batched($count, $step, () => {
    $count.set(0)
    $step.set(1)
  })
})
```

```ts
// stores/filters.ts
import { map } from 'nanostores'

// карта: набор связанных полей с изменением по ключу
export const $filters = map({ query: '', page: 1 })

$filters.setKey('page', 2) // уведомляет только подписчиков этого стора
```

```ts
// stores/user.ts
import { atom } from 'nanostores'

export interface User {
  id: string
  name: string
  roles: string[]
}

export const $user = atom<User | null>(null)

export function login(user: User) {
  $user.set(user)
}

export function logout() {
  $user.set(null)
}

export function hasRole(role: string) {
  return $user.get()?.roles.includes(role) ?? false
}
```

`map` удобен для набора связанных полей: `$profile.setKey('name', 'Аня')` меняет один ключ и уведомляет подписчиков. `computed` принимает массив сторов и пересчитывается только при изменении зависимостей.

## Использование во Vue

Схема: путь от атома до компонента — `useStore` подписывается на атом и `computed`, изменение идёт через `action`, `onMount` живёт по числу подписчиков.

```mermaid
flowchart TD
  A1["$count = atom(0)"] --> ACT["action increment"]
  A2["$step = atom(1)"] --> ACT
  ACT -->|"set"| A1
  A1 --> C1["computed $double"]
  A1 --> U1["useStore($count)"]
  C1 --> U2["useStore($double)"]
  U1 --> CMP["ref в компоненте"]
  U2 --> CMP
  CMP -->|"клик"| ACT
  A1 --> MOUNT["onMount: первый подписчик"]
  MOUNT --> CLEAN["cleanup при отписке последнего"]
```

```vue
<script setup lang="ts">
import { useStore } from '@nanostores/vue'
import { $count, $double, increment } from '@/stores/counter'

// возвращает Ref, который обновляется при изменении атома
const count = useStore($count)
const double = useStore($double)
</script>

<template>
  <button @click="increment()">{{ count }} / {{ double }}</button>
</template>
```

`useStore` подписывается при монтировании и отписывается при размонтировании; в отличие от Pinia, здесь нет `storeToRefs` — атом и есть ref-подобная сущность.

## Жизненный цикл: `onMount`

```ts
import { atom, onMount } from 'nanostores'

export const $online = atom(false)

// выполняется при появлении первого подписчика, cleanup — при исчезновении последнего
onMount($online, () => {
  const update = () => $online.set(navigator.onLine)
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  update()

  return () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
})
```

Это ленивая инициализация: подписка на сокет или `matchMedia` не создаётся, пока состояние никто не читает. На сервере `onMount` не выполняется — удобно для браузерных API.

## SSR

У nanostores нет встроенной сериализации состояния и нет инстанса на запрос: атом на уровне модуля — общий на процесс Node.

```ts
// ❌ на сервере пользователь из запроса A попадёт в ответ B
export const $currentUser = atom<User | null>(null)
```

Рабочие схемы:

1. **Фабрика на запрос.** Сторы создаются в функции и передаются через контекст фреймворка.
   ```ts
   export function createUserStore(initial: User | null = null) {
     return { user: atom(initial) }
   }
   ```
2. **Только клиентское состояние на модульном уровне.** Тема, размер сайдбара, состояние виджета — безопасно, если не содержит данных пользователя.
3. **Гидрация вручную.** На сервере сериализуйте нужные атомы в HTML, на клиенте вызовите `.set()` до первого рендера. Готового механизма, как `pinia.state.value`, здесь нет.

## Отличие от Pinia

| Критерий | Pinia | Nanostores |
|---|---|---|
| Модель | несколько крупных сторов | много мелких атомов |
| Инстанс | обязателен (`createPinia`) | не нужен |
| Регистрация | `id` + devtools-граф | просто модуль |
| Размер | небольшой, но с зависимостями | 351–844 Б, zero-deps |
| Devtools | полный: state, actions, time-travel | значения атомов, без таймлайна |
| Плагины | богатый API | почти нет (только `onMount`/`listenKeys`) |
| SSR | встроенная гидрация | вручную |
| Кросс-фреймворк | только Vue | Vue, React, Svelte, Solid, Lit, vanilla |
| Композиция | импорт стора в стор | `computed`/`batched` над атомами |
| Типизация | вывод из `state` | вывод из `atom<T>` |

## Когда оправдано

- **Острова и гибридные страницы** (Astro, Islands Architecture): состояние должно быть доступно Vue-, React- и vanilla-скриптам одновременно.
- **Микрофронтенды**: общий контракт в виде атомов не тянет Pinia в каждый бандл и не требует общего инстанса.
- **Web Components / виджеты**, встраиваемые на чужие страницы: `@nanostores/vue` + `defineCustomElement` дают независимый компонент с собственным состоянием.
- **Кросс-фреймворковые команды**: одна модель состояния на Vue-приложение и React-админку.
- **Очень маленькие приложения**, где Pinia — лишние 2 КБ и лишний слой.

Во всех остальных случаях (SPA на Vue, Nuxt, админка) Pinia дешевле по сопровождению: devtools, плагины, SSR-гидрация и предсказуемая структура уже есть.

## Ограничения devtools

`@nanostores/vue/devtools` показывает значения атомов в Vue Devtools. Чего нет:

- таймлайна изменений и time-travel;
- журнала действий с аргументами (в Pinia это `$onAction`);
- графа зависимостей сторов;
- встроенного snapshot/restore.

Отладка сводится к `$store.subscribe(console.log)` и явным логам в `action`. Для сложного состояния это ощутимая потеря.

## Ограничения библиотеки

- Нет единого места, где видно всё состояние: чтобы понять приложение, нужно найти все атомы.
- Нет встроенных `$reset`, `$patch`, `$subscribe` с типами мутаций — только `set`/`subscribe`.
- Нет плагинной инфраструктуры: persist, undo, логирование пишутся руками через `subscribe`.
- SSR-гидрация и изоляция запросов — ответственность приложения.
- Мутация объекта внутри атома не отслеживается: `$obj.get().x = 1` не уведомит подписчиков. Нужно `$obj.set({ ...$obj.get(), x: 1 })`.

## Связанное

- [[State Management Patterns]]
- [[Shared State with Composables]]
- [[Pinia]]
- [[Local State vs Provide, Inject vs Global]]
- [[Islands Architecture (Vue)]]
