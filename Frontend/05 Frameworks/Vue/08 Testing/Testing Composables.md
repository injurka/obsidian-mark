---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Testing Composables

Композабл — функция, использующая реактивность Vue: `ref`, `computed`, `watch`, хуки жизненного цикла. Поэтому тестировать его «как обычную функцию» можно не всегда: часть API требует активного экземпляра компонента или эффект-скоупа.

> [!info] Актуально на декабрь 2026: Vue 3.5.47. `effectScope` стабилен с 3.2, `onScopeDispose` — часть публичного API. Тесты запускаются в Vitest 5.1.2.

Схема: композабл в эффект-скоупе — от создания scope до проверки cleanup.

```mermaid
flowchart TD
  Scope["effectScope()"] --> Run["scope.run: вызов композабла"]
  Run --> Effects["watch, watchEffect, onScopeDispose"]
  Effects --> Next["nextTick: дождаться flush pre"]
  Next --> Assert["Ассершены по ref и computed"]
  Assert --> Stop["scope.stop: имитация размонтирования"]
  Stop --> Cleanup["Проверка cleanup: слушатели и таймеры"]
  Run -->|"нужны onMounted или provide"| Setup["withSetup через createApp"]
  Setup --> Unmount["app.unmount в afterEach"]
```

## Три способа вызвать композабл

| Способ | Когда | Ограничение |
|---|---|---|
| Прямой вызов | только `ref`/`computed`/`watch` | хуки жизненного цикла не сработают |
| `effectScope().run()` | нужны `watch`, `watchEffect`, `onScopeDispose` | нет `onMounted`/`onUnmounted` |
| Хелпер с `createApp` | нужны хуки компонента, `provide/inject` | тяжелее, требует `app.unmount()` |

## effectScope

```ts
// src/composables/useDocumentTitle.ts
import { onScopeDispose, ref, watch } from 'vue'

export function useDocumentTitle(title: () => string) {
  const current = ref(title())
  const stop = watch(title, (value) => {
    current.value = value
    document.title = value
  })

  onScopeDispose(() => {
    stop()
    document.title = ''
  })

  return current
}
```

```ts
import { effectScope, ref } from 'vue'
import { expect, test } from 'vitest'
import { useDocumentTitle } from './useDocumentTitle'

test('обновляет заголовок и убирает его при остановке скоупа', () => {
  const scope = effectScope()
  const source = ref('Главная')
  const title = scope.run(() => useDocumentTitle(() => source.value))!

  expect(document.title).toBe('Главная')

  source.value = 'Корзина'
  expect(title.value).toBe('Корзина')
  expect(document.title).toBe('Корзина')

  scope.stop() // имитирует размонтирование компонента
  expect(document.title).toBe('')
})
```

`scope.stop()` — единственный способ проверить cleanup без монтирования. Если в композабле забыли `onScopeDispose`, подписка или таймер останутся жить — проверяйте это явно шпионом на `removeEventListener`/`clearInterval`.

## Хелпер-обёртка с компонентом

Когда нужны `onMounted`, `provide/inject` или `getCurrentInstance`, композабл вызывают внутри фиктивного приложения:

```ts
// tests/withSetup.ts
import { createApp, type App } from 'vue'

export function withSetup<T>(composable: () => T): { result: T; app: App } {
  let result!: T

  const app = createApp({
    setup() {
      result = composable()
      return () => null // компонент ничего не рендерит
    },
  })

  app.mount(document.createElement('div'))
  return { result, app }
}
```

В тесте: `const { result, app } = withSetup(() => useIntersection(el))`, дальше ассершены по `result`, а `app.unmount()` — в `afterEach`.

> [!warning] Без `app.unmount()` не выполнится `onUnmounted`, а слушатели и таймеры останутся жить: тест «пройдёт», утечка останется.

## Реактивность и nextTick

`ref` и `computed` обновляются синхронно: после `count.value++` значение `computed` уже новое. А `watch` с дефолтным `flush: 'pre'` и DOM ждут микротаска:

```ts
import { nextTick, ref, watch } from 'vue'
import { expect, test } from 'vitest'

test('watch срабатывает после nextTick', async () => {
  const source = ref(0)
  const seen: number[] = []
  watch(source, (value) => seen.push(value))

  source.value = 1
  expect(seen).toEqual([]) // ещё не сработал

  await nextTick()
  expect(seen).toEqual([1])
})
```

Если композабл сам вызывает `nextTick`, не добавляйте второй `await` «на всякий случай»: лишние тики маскируют гонки.

## Мок API через vi.mock

```ts
import { vi } from 'vitest'
import { fetchUsers } from '@/api/users'

vi.mock('@/api/users', () => ({ fetchUsers: vi.fn() }))
const mockedFetchUsers = vi.mocked(fetchUsers)
```

Дальше — `mockResolvedValue`, `mockRejectedValue`, `mockImplementationOnce`. Два правила: `vi.mock` только на верхнем уровне файла (Vitest 5 бросает ошибку внутри `describe`/функций), и мокайте **границу** (HTTP-клиент), а не бизнес-логику — иначе тест проверяет мок. Для сетевых сценариев предпочтительнее [[Mocking API (MSW)]]; для глобального `fetch` хватает `vi.stubGlobal('fetch', vi.fn())` + `vi.unstubAllGlobals()`.

## Таймеры

```ts
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { usePolling } from './usePolling'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('опрашивает сервер каждые 5 секунд', async () => {
  const request = vi.fn().mockResolvedValue({ ok: true })
  const { start, stop } = usePolling(request, 5000)

  start()
  expect(request).toHaveBeenCalledTimes(1)

  await vi.advanceTimersByTimeAsync(5000)
  expect(request).toHaveBeenCalledTimes(2)
  stop()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(request).toHaveBeenCalledTimes(2)
})
```

`advanceTimersByTimeAsync` обязателен, если внутри таймера есть `await`. `vi.useFakeTimers()` подменяет и `Date` — фиксируйте время через `vi.setSystemTime()`, если композабл пишет `createdAt`.

## SSR-режим

Композабл, обращающийся к `window`, в SSR упадёт. Проверка в `environment: 'node'` — самый дешёвый способ это поймать:

```ts
// @vitest-environment node
import { expect, test } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { useViewportWidth } from './useViewportWidth' // читает window.innerWidth

test('не падает без window и рендерит дефолт', async () => {
  const app = createSSRApp({
    setup() {
      const width = useViewportWidth()
      return () => h('span', String(width.value))
    },
  })

  await expect(renderToString(app)).resolves.toContain('0')
})
```

## Утечки и cleanup

| Эффект | Чем проверить |
|---|---|
| `addEventListener` | шпион на `removeEventListener` после `scope.stop()` |
| `setInterval`/`setTimeout` | `vi.getTimerCount() === 0` после остановки |
| `IntersectionObserver` | мок конструктора с `disconnect` |
| Запрос | `AbortController` отменён при остановке |

## Пример: useFetch

```ts
// src/composables/useFetch.ts
import { ref, shallowRef } from 'vue'

export function useFetch<T>(url: string) {
  const data = shallowRef<T | null>(null)
  const error = ref<string | null>(null)
  const loading = ref(false)

  async function execute() {
    loading.value = true
    error.value = null
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      data.value = (await response.json()) as T
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'unknown error'
    } finally {
      loading.value = false
    }
  }

  return { data, error, loading, execute }
}
```

```ts
// src/composables/useFetch.test.ts
import { afterEach, expect, test, vi } from 'vitest'
import { useFetch } from './useFetch'

afterEach(() => vi.unstubAllGlobals())

test('складывает данные и снимает loading', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => [{ id: 1 }] }),
  )

  const { data, loading, execute } = useFetch<{ id: number }[]>('/api/users')

  const pending = execute()
  expect(loading.value).toBe(true) // состояние до ответа — часть контракта

  await pending
  expect(loading.value).toBe(false)
  expect(data.value).toEqual([{ id: 1 }])
})

test('переводит HTTP-ошибку в error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))

  const { data, error, execute } = useFetch('/api/users')
  await execute()

  expect(error.value).toBe('HTTP 503')
  expect(data.value).toBeNull()
})
```

## Связанное

- [[Vitest]]
- [[Composables (Vue Core)]]
- [[Effect Scope & onScopeDispose]]
- [[Async Composables]]
- [[Mocking API (MSW)]]
