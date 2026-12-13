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

# Плагины сторов Pinia

Плагин — это функция, которую Pinia вызывает при создании каждого стора. Она получает контекст (`pinia`, `app`, `store`, `options`) и может вернуть объект, который сольётся в стор: методы, свойства, обёртки над действиями. Всё, что в Pinia делается «сквозным образом» — persist, undo/redo, логирование, инъекция роутера — это плагины.

> [!info] Актуально на декабрь 2026: Pinia 4.1.0. API плагинов не менялся с 2.x; в 4.0 пакет стал ESM-only.

Схема: путь от `pinia.use()` до свойств на сторе — и четыре способа расширения, у каждого своё место для состояния и внешних инстансов.

```mermaid
flowchart TD
  REG["pinia.use(plugin) до app.use(pinia)"] --> WHEN{"стор создан после установки?"}
  WHEN -->|"нет"| SKIP["стор без расширений"]
  WHEN -->|"да, на первом useStore()"| CTX["контекст: pinia, app, store"]
  CTX --> WAY{"как расширяем"}
  WAY -->|"вернуть объект"| MERGE["слияние в стор, devtools"]
  WAY -->|"присвоить"| DIR["store.hello и _customProperties"]
  MERGE --> ORD["порядок pinia.use = порядок выполнения"]
  DIR --> ORD
  CTX --> ST["toRef в $state → SSR"]
  CTX --> RAW["markRaw для инстанса"]
```

## Контракт плагина

```ts
import type { PiniaPluginContext } from 'pinia'

export function myPlugin({ pinia, app, store, options }: PiniaPluginContext) {
  console.debug('плагин для', store.$id, { pinia, app, options })
  return {
    $storeId: () => store.$id, // метод появится у каждого стора
  }
}
```

| Поле контекста | Что это |
|---|---|
| `pinia` | инстанс, созданный `createPinia()` |
| `app` | приложение Vue (`createApp`) |
| `store` | стор, который сейчас создаётся |
| `options` | объект/третья функция, переданные в `defineStore` (включая кастомные опции) |

```ts
import { createPinia } from 'pinia'

const pinia = createPinia()
pinia.use(myPlugin)
app.use(pinia)
```

> [!warning] Плагины применяются только к сторам, созданным **после** установки плагина и **после** `app.use(pinia)`. Регистрируйте их до монтирования приложения, иначе часть сторов останется без расширений.

## Расширение стора

```ts
// вернуть объект — свойства попадут в devtools автоматически
pinia.use(() => ({ hello: 'world' }))

// присвоить напрямую — тогда добавьте ключ в _customProperties (dev)
pinia.use(({ store }) => {
  store.hello = 'world'
  if (import.meta.env.DEV) store._customProperties.add('hello')
})
```

Стор обёрнут в `reactive`, поэтому `ref` из плагина разворачивается автоматически: `store.individual = ref('secret')` читается как строка, а один и тот же `sharedRef`, присвоенный нескольким сторам, разделяется между ними.

### Новое состояние и SSR

Если плагин добавляет **состояние**, его нужно положить в два места: на стор (для доступа) и в `store.$state` (для devtools и сериализации при SSR).

```ts
import { ref, toRef } from 'vue'

pinia.use(({ store }) => {
  if (!Object.hasOwn(store.$state, 'hasError')) {
    store.$state.hasError = ref(false) // попадёт в SSR-снимок
  }
  // один и тот же ref доступен и как store.hasError, и как store.$state.hasError
  store.hasError = toRef(store.$state, 'hasError')
})
```

Изменения состояния внутри плагина происходят до активации стора и **не вызывают подписок**.

### Внешние инстансы

Роутер, SDK, класс-сервис оборачивайте в `markRaw`, иначе Vue сделает их глубоко реактивными и сломает внутренние состояния:

```ts
import { markRaw } from 'vue'
import { router } from '@/router'

pinia.use(({ store }) => {
  store.router = markRaw(router) // без markRaw Vue сделает роутер глубоко реактивным
})
```

## `$subscribe` и `$onAction` внутри плагина

Внутри плагина доступны обычные `store.$subscribe(cb)` и `store.$onAction(cb)`: подписки живут столько же, сколько стор, — `detached` не нужен, компонента-владельца нет. Примеры ниже.

## Пример: логирование

```ts
import type { PiniaPluginContext } from 'pinia'

export function loggerPlugin({ store }: PiniaPluginContext) {
  store.$onAction(({ name, args, after, onError }) => {
    const started = performance.now()
    console.debug(`→ ${store.$id}.${name}`, args)
    after((result) => {
      console.debug(`← ${store.$id}.${name}`, Math.round(performance.now() - started), 'ms', result)
    })
    onError((error) => {
      console.error(`✖ ${store.$id}.${name}`, error)
    })
  })
}
```

## Пример: undo / redo

```ts
import type { PiniaPluginContext } from 'pinia'

interface HistoryConfig {
  limit?: number
}

export function historyPlugin({ store, options }: PiniaPluginContext) {
  const config = options.history as HistoryConfig | undefined
  if (!config) return

  const limit = config.limit ?? 50
  const past: string[] = []
  const future: string[] = []
  let current = JSON.stringify(store.$state)
  let applying = false

  store.$subscribe(
    (_mutation, state) => {
      if (applying) return
      past.push(current)
      if (past.length > limit) past.shift()
      current = JSON.stringify(state)
      future.length = 0
    },
    { detached: true, flush: 'sync' },
  )

  return {
    $canUndo: () => past.length > 0,
    $canRedo: () => future.length > 0,
    $undo() {
      const previous = past.pop()
      if (!previous) return
      future.push(current)
      current = previous
      applying = true
      store.$patch(JSON.parse(previous))
      applying = false
    },
    $redo() {
      const next = future.pop()
      if (!next) return
      past.push(current)
      current = next
      applying = true
      store.$patch(JSON.parse(next))
      applying = false
    },
  }
}
```

Ограничение: `JSON.stringify` теряет `Date`, `Map`, `Set` и циклические ссылки. Для сложного состояния берите структурированное клонирование (`structuredClone`) или патчи, а не снимки. Включается плагин кастомной опцией в `defineStore` — `history: { limit: 100 }`.

## Пример: persisted state

```ts
pinia.use(({ store, options }) => {
  const key = (options.persist as { key?: string } | undefined)?.key
  if (!key || typeof localStorage === 'undefined') return

  const raw = localStorage.getItem(key)
  if (raw) store.$patch(JSON.parse(raw)) // ошибки парсинга — на совести вызывающего

  store.$subscribe((_m, state) => localStorage.setItem(key, JSON.stringify(state)), {
    detached: true,
  })
})
```

Для продакшена лучше готовая библиотека с `pick`/`omit`, версионированием и Nuxt-модулем — [[pinia-plugin-persistedstate]].

## Пример: общий `$reset` для setup-сторов

Встроенный `$reset()` есть только у option stores. Плагин может добавить его всем:

```ts
import type { PiniaPluginContext } from 'pinia'

// встроенный $reset() есть только у option stores
export function resetPlugin({ store }: PiniaPluginContext) {
  const initial = JSON.parse(JSON.stringify(store.$state))
  return { $resetToInitial: () => store.$patch(initial) }
}
```

## Типизация

```ts
import 'pinia'
import type { Router } from 'vue-router'

declare module 'pinia' {
  // свойства и методы стора
  export interface PiniaCustomProperties {
    router: Router
    $undo: () => void
    $redo: () => void
  }

  // состояние, добавленное плагином (видно в store.$state и в SSR)
  export interface PiniaCustomStateProperties<S> {
    hasError: boolean
  }

  // кастомные опции defineStore — и для option, и для setup сторов
  export interface DefineStoreOptionsBase<S, Store> {
    history?: { limit?: number }
    persist?: { key?: string } | boolean
  }
}
```

Имена generic-параметров в расширениях должны совпадать с исходными (`Id`, `S`, `G`, `A`) — иначе типы не сработают.

## Nuxt

```ts
// plugins/pinia.ts
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.$pinia.use(myPlugin)
})
```

Модуль `@pinia/nuxt` сам создаёт инстанс и подключает его к SSR; плагин добавляется обычным Nuxt-плагином.

## Порядок и подводные камни

- Плагины выполняются в порядке `pinia.use()`, каждый следующий видит результат предыдущего.
- Плагин не должен зависеть от того, что стор уже используется в компоненте: он вызывается при первом `useStore()`.
- Тяжёлые подписки (`flush: 'sync'`, запись в localStorage на каждое изменение) заметно бьют по производительности — используйте батчинг и debounce.
- При SSR плагин выполняется на сервере: обращений к `window`/`localStorage` без проверки быть не должно.

## Связанное

- [[Pinia]]
- [[pinia-plugin-persistedstate]]
- [[SSR with Pinia]]
- [[Testing Pinia Stores]]
- [[Plugin Architecture (Vue)]]
