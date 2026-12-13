---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/composables
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Composable Design Patterns

Композаблы собираются из повторяемых форм: options-объект вместо десятка позиционных аргументов, предсказуемый набор возвращаемых ref-ов, инъекция состояния в поддерево, композиция мелких композаблов в фасад. Ниже — формы, которые пережили несколько проектов, и антипаттерны, которые их ломают.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). `InjectionKey` — с 3.0, `createInjectionState` — VueUse 15.1.0, `toValue()` — с 3.3.

## Options-объект последним аргументом

Позиционные аргументы плохо масштабируются: третий флаг через полгода никто не вспомнит. Объект опций даёт значения по умолчанию, самодокументируемый вызов и расширение без ломания сигнатуры.

```ts
// composables/useHotkey.ts
import { onMounted, onScopeDispose } from 'vue'

export interface UseHotkeyOptions {
  event?: 'keydown' | 'keyup'
}

export function useHotkey(
  combo: string,
  handler: () => void,
  options: UseHotkeyOptions = {},
) {
  const { event = 'keydown' } = options

  function onKey(e: KeyboardEvent) {
    if (e.key.toLowerCase() !== combo.toLowerCase()) return
    e.preventDefault()
    handler()
  }

  onMounted(() => window.addEventListener(event, onKey))
  onScopeDispose(() => window.removeEventListener(event, onKey))
}
```

```ts
useHotkey('escape', close) // или useHotkey('k', openPalette, { event: 'keyup' })
```

Правила: обязательные аргументы — позиционные, необязательные — в объекте; дефолты через деструктуринг; тип опций экспортируется, чтобы композабл можно было обернуть.

## Возврат: именованные ref-ы и действия

| Группа | Имена | Пример |
|---|---|---|
| Данные | существительное | `data`, `items`, `user` |
| Состояние процесса | `status`, `isLoading`, `hasError` | `status: 'idle'` |
| Производные | прилагательное | `isEmpty`, `formatted`, `isDirty` |
| Действия | глагол | `refresh`, `reset`, `toggle` |

Возвращается plain-объект: его деструктурируют в компоненте, и ref-ы сохраняют связь с состоянием. `reactive()`-обёртка ломает деструктуринг, поэтому её отдают только осознанно: `const { items, isEmpty, refresh } = useCart()`. Действия важны не меньше данных — компонент не должен знать, как устроен массив внутри, только вызвать `remove(id)`.

## Инжектируемый композабл (createInjectionState)

Когда состояние общее для поддерева, но не для всего приложения, композабл делят на пару «провайдер + потребитель». Типизация — через `InjectionKey`.

```ts
// composables/createInjectionState.ts
import { inject, provide, type InjectionKey } from 'vue'

export function createInjectionState<T>(factory: () => T) {
  const key: InjectionKey<T> = Symbol('injected-state')

  const useProvider = (): T => {
    const state = factory()
    provide(key, state) // доступно только потомкам
    return state
  }

  const useInjectedState = (): T => {
    const state = inject(key)
    if (state === undefined) throw new Error('Нет провайдера: вызовите useProvider выше по дереву')
    return state
  }

  return [useProvider, useInjectedState] as const
}
```

```ts
// composables/useCart.ts
import { computed, readonly, ref } from 'vue'
import { createInjectionState } from './createInjectionState'

interface CartItem { id: string; price: number; qty: number }

export const [useProvideCart, useCart] = createInjectionState(() => {
  const items = ref<CartItem[]>([])
  const total = computed(() => items.value.reduce((sum, i) => sum + i.price * i.qty, 0))
  return { items: readonly(items), total } // состояние только на чтение
})
```

```vue
<script setup lang="ts">
import { useProvideCart } from '@/composables/useCart'
useProvideCart()
</script>

<template><slot /></template>
```

Потребитель вызывает `useCart()` на любой глубине — без props и emit. В VueUse 15 есть готовая `createInjectionState`; своя нужна, если не хочется тянуть зависимость или требуется другая сигнатура.

## Композиция композаблов

Композабл вызывает композаблы — это и есть Composition API. Фасад скрывает детали и оставляет один публичный интерфейс.

```ts
// composables/useUserProfile.ts
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useAsync } from './useAsync'

interface User { id: string; name: string; email: string }

export function useUserProfile(id: MaybeRefOrGetter<string>) {
  const user = useAsync<User>((signal) =>
    fetch(`/api/users/${toValue(id)}`, { signal }).then((r) => r.json() as Promise<User>),
  )

  const initials = computed(() =>
    (user.data.value?.name ?? '').split(' ').map((part) => part[0] ?? '').join('').toUpperCase(),
  )

  watch(() => toValue(id), () => { void user.execute() })

  return { user, initials }
}
```

Схема: фасад собирает мелкие композаблы, компонент видит один интерфейс.

```mermaid
flowchart TD
    V["UserProfile.vue"] --> F["useUserProfile(id)"]
    F --> A["useAsync(user)"]
    F --> N["computed initials"]
    A --> E["abort, гонки, статусы"]
```

## Событийный композабл

Шина событий на замыкании: типизированная, без глобального синглтона, умирает вместе с владельцем.

```ts
// composables/useEventBus.ts
import { onScopeDispose } from 'vue'

type Handler<T> = (payload: T) => void

export function useEventBus<T>() {
  const handlers = new Set<Handler<T>>()

  function on(handler: Handler<T>): () => void {
    handlers.add(handler)
    return () => { handlers.delete(handler) } // ручная отписка
  }

  function emit(payload: T) {
    for (const handler of [...handlers]) handler(payload) // копия: on/off внутри обработчика безопасны
  }

  onScopeDispose(() => handlers.clear())

  return { on, emit }
}
```

```ts
const { on, emit } = useEventBus<{ id: string }>()
on(({ id }) => console.log('выбран', id)) // отписка не нужна: scope очистит
```

Для DOM-событий тот же приём с `useEventListener`, для межкомпонентных — `provide/inject` или Pinia. Глобальное `window`-событие как шина приложения — антипаттерн: его видят все, включая сторонние виджеты.

## Тестируемый API

Композабл тестируется без мока глобалов, если зависимости приходят аргументами.

- Время, сеть, `localStorage`, `IntersectionObserver` инжектируются: `createLoader({ fetcher, now: Date.now })`; публичный контракт — возвращаемые ref-ы, а не внутренние переменные.

## Антипаттерны

| Антипаттерн | Чем плохо | Как правильно |
|---|---|---|
| God-composable на 400 строк | не тестируется, конфликтует с другими | разбить на 3–4 по ответственности |
| Возврат `reactive()` | деструктуринг теряет реактивность | plain-объект с ref-ами |
| Module-scope состояние с данными пользователя | SSR-утечка, тесты, HMR | фабрика, `provide` или Pinia |
| Побочный эффект на import модуля | выполняется до `app.mount()` | внутри `setup()` или `onMounted()` |
| `inject()` без проверки | `undefined` всплывает глубоко в шаблоне | throw с понятным сообщением |
| `use`-префикс на чистой функции | ложное ожидание setup-контекста | обычное имя |

## Связанное

- [[Composables (Vue Core)]] — базовая механика и возврат значений.
- [[Rules for Composables]] — правила аргументов, вызова и очистки.
- [[Stateful vs Stateless Composables]] — фабрики, синглтоны, `effectScope`.
- [[Async Composables]] — `useAsync`, отмена и гонки.
- [[Dependency Injection (Provide, Inject Pattern)]] — `provide/inject` и `InjectionKey`.
