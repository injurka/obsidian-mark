---
type: hub
tags:
  - vue/reactivity
  - vue/reactivity/composables
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Composables
---

# Composables (Vue Core)

Композабл — функция, построенная на Composition API (`ref`, `computed`, `watch`, хуки жизненного цикла), которая инкапсулирует и переиспользует **stateful-логику**. Компонент вызывает `useMouse()` и получает реактивные координаты, не зная, откуда они берутся; логика живёт в отдельном файле и тестируется без монтирования компонента.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode, alien-signals). `MaybeRefOrGetter` и `toValue()` — с 3.3, `onScopeDispose(fn, failSilently)` — с 3.5.

## Что считается композаблом

Определение из документации: функция, которая использует Composition API и вызывается синхронно во время `setup()`. Отсюда два следствия:

- **Не каждая утилита — композабл.** `formatPrice()` без реактивности — обычная функция, префикс `use` только запутает читателя.
- **Не каждая функция с `use` — композабл.** Если внутри `inject()`, `onMounted()` или `watch()`, ей нужен активный инстанс, и вне `setup()` она не работает.

| Признак | Композабл | Утилита |
|---|---|---|
| Использует `ref`/`computed`/`watch` | да | нет |
| Регистрирует хуки жизненного цикла | может | нет |
| Требует вызова в `setup()` | да, если есть хуки или `inject` | нет |
| Возвращает реактивное состояние | обычно | нет |
| Пример | `useMouse`, `useFetch` | `formatDate`, `debounce` |

## Структура `useX()`

Устоявшийся порядок внутри функции: аргументы → состояние → производные значения → действия → побочные эффекты → возврат. Такой файл читается сверху вниз, как компонент.

```ts
// composables/useMouse.ts
import { onMounted, onScopeDispose, ref } from 'vue'

export function useMouse() {
  // 1. состояние, которым владеет композабл
  const x = ref(0)
  const y = ref(0)

  // 2. действие
  function update(event: MouseEvent) {
    x.value = event.pageX
    y.value = event.pageY
  }

  // 3. эффект с обязательной очисткой
  onMounted(() => window.addEventListener('mousemove', update))
  onScopeDispose(() => window.removeEventListener('mousemove', update))

  // 4. публичный API
  return { x, y }
}
```

```vue
<script setup lang="ts">
import { useMouse } from '@/composables/useMouse'

const { x, y } = useMouse() // деструктуринг не рвёт реактивность: это ref-ы
</script>

<template>Курсор: {{ x }}, {{ y }}</template>
```

`onMounted` здесь не украшение: на SSR этот хук не вызывается, поэтому обращение к `window` не уронит серверный рендер. `onScopeDispose` вместо `onUnmounted` — чтобы композабл работал и вне компонента.

## Возврат: объект или массив

Документация рекомендует **plain-объект с ref-ами**. Причина прагматичная: объект деструктурируют в компоненте, и `x` остаётся ref-ом, связанным с состоянием внутри композабла. Если вернуть `reactive({ x, y })`, деструктуринг потеряет связь.

| Форма | Пример | Плюс | Минус |
|---|---|---|---|
| Объект с ref-ами | `{ data, error, refresh }` | деструктуринг сохраняет реактивность, имена явные | многословнее |
| `reactive`-объект | `reactive(useMouse())` | доступ через `mouse.x`, ref-ы разворачиваются | нельзя деструктурировать |
| Кортеж `as const` | `const [value, toggle] = useToggle(false)` | компактно, как `useState` в React | позиционно, легко перепутать |

Кортеж уместен, когда значений ровно два и семантика очевидна: `const [value, toggle] = useToggle()` читается лучше, чем `const { value, toggle }`. Возвращая кортеж, ставьте `as const`, иначе TypeScript выведет массив и потеряет типы элементов.

## Переиспользование: состояние или логика

Композабл переиспользует **логику**, а состояние создаёт заново при каждом вызове. Это ключевое отличие от синглтона на уровне модуля.

```ts
const a = useCounter() // свой count
const b = useCounter() // другой count

a.increment()
a.count.value // 1
b.count.value // 0 — инстансы независимы
```

Если нужен общий экземпляр, состояние поднимают на уровень модуля или передают через `provide` — но это уже дизайн стора (см. [[Shared State with Composables]]).

Схема: как выбрать форму — чистая утилита, композабл-фабрика или глобальный стор.

```mermaid
flowchart TD
    A["Нужна переиспользуемая логика"] --> B{"Есть реактивное состояние"}
    B -- "нет" --> C["Обычная функция-утилита<br/>префикс use не нужен"]
    B -- "да" --> D{"Состояние общее для<br/>нескольких компонентов"}
    D -- "нет, своё у каждого" --> E["useX как фабрика на вызов"]
    D -- "да" --> F{"Нужны devtools, SSR-гидрация,<br/>плагины, история изменений"}
    F -- "да" --> G["Pinia-стор"]
    F -- "нет" --> H["Синглтон в module scope<br/>или createSharedComposable"]
```

## Отличие от миксинов и HOC

| | Миксин (Vue 2) | HOC / renderless-компонент | Композабл |
|---|---|---|---|
| Источник свойств | неясен, слияние в `this` | props и slots, явно | деструктуринг, явно |
| Конфликт имён | молчаливое слияние, компонент выигрывает | коллизия props | переименование при деструктуринге |
| Параметры | нет | props | аргументы функции |
| Типизация | ломается из-за слияния | средняя | полная, TS видит типы |
| Лишний узел в дереве | нет | да | нет |
| Связь между частями | неявная через `this` | через props/slots | явная: значение передали дальше |

## Пример: `useFetch`

Классическая задача — загрузка с перезагрузкой при изменении URL. Аргумент принимается как `MaybeRefOrGetter`, нормализуется через `toValue()` **внутри** эффекта, иначе зависимость не будет отслежена.

```ts
// composables/useFetch.ts
import { ref, toValue, watchEffect, type MaybeRefOrGetter, type Ref } from 'vue'

interface UseFetchResult<T> {
  data: Ref<T | null>
  error: Ref<Error | null>
  isLoading: Ref<boolean>
}

export function useFetch<T>(url: MaybeRefOrGetter<string>): UseFetchResult<T> {
  const data = ref<T | null>(null) as Ref<T | null>
  const error = ref<Error | null>(null)
  const isLoading = ref(false)

  watchEffect(async () => {
    const target = toValue(url) // внутри эффекта: зависимости трекаются
    isLoading.value = true
    error.value = null
    try {
      const res = await fetch(target)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      data.value = (await res.json()) as T
    } catch (e) {
      error.value = e instanceof Error ? e : new Error(String(e))
    } finally {
      isLoading.value = false
    }
  })

  return { data, error, isLoading }
}
```

Вызов принимает ref или геттер, например `useFetch(userIdRef)`: при смене значения запрос уходит заново. Гонки и отмена здесь не решены сознательно — это тема [[Async Composables]].

## Пример: `useDebounce`

`customRef` даёт полный контроль над `track`/`trigger`, поэтому debounce получается без таймеров в компоненте.

```ts
// composables/useDebounce.ts
import { customRef, onScopeDispose } from 'vue'

export function useDebounce<T>(initial: T, delay = 300) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let value = initial

  const debounced = customRef<T>((track, trigger) => ({
    get() {
      track()
      return value
    },
    set(next: T) {
      clearTimeout(timer)
      timer = setTimeout(() => {
        value = next
        trigger() // подписчики узнают о новом значении только сейчас
      }, delay)
    },
  }))

  onScopeDispose(() => clearTimeout(timer))
  return debounced
}
```

Дальше `debouncedTerm` передаётся в `useFetch` как зависимость: запрос уходит только после 400 мс тишины.

## Когда композабл, а когда стор

- **Композабл** — состояние локальное, SSR-гидрация не нужна, devtools не критичны.
- **Pinia** — состояние общее для несвязанных частей, нужны `$patch`, `$subscribe`, плагины и сериализация на сервере.
- **Композабл с синглтоном** — между ними: дешево, но без инфраструктуры.

Граница простая: если состояние переживает компонент и влияет на других потребителей — это стор, даже если технически это `ref` в модуле.

## Связанное

- [[Rules for Composables]] — где вызывать, как принимать аргументы, кто чистит эффекты.
- [[Stateful vs Stateless Composables]] — владение состоянием, синглтоны и `effectScope`.
- [[Async Composables]] — отмена, гонки и Suspense внутри композаблов.
- [[Composable Design Patterns]] — options-объект, инъекция, композиция.
- [[Shared State with Composables]] — общий `ref` в module scope и его риски.
