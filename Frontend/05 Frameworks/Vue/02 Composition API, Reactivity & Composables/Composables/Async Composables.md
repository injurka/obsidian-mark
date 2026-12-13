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

# Async Composables

Асинхронный композабл не возвращает `Promise` — он возвращает ref-ы состояния (`data`, `error`, `status`) и функцию запуска. Промис живёт внутри, компонент остаётся синхронным и рендерит loading/error сам. Главные проблемы здесь не «как сделать запрос», а отмена, гонки и очистка.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). `onScopeDispose` — с 3.2, `onWatcherCleanup()` — с 3.5; `<Suspense>` по-прежнему экспериментален. Nuxt: `useAsyncData`/`useFetch` в 4.7.1.

## Состояние операции

Минимальный набор — четыре значения, а не три: отдельно «ещё не запускали» и «уже загружаем».

```ts
type AsyncStatus = 'idle' | 'pending' | 'success' | 'error'
```

| Поле | Тип | Зачем |
|---|---|---|
| `data` | `Ref<T \| null>` | результат последнего успешного вызова |
| `error` | `Ref<Error \| null>` | последняя ошибка, сбрасывается при новом запуске |
| `status` | `Ref<AsyncStatus>` | различает `idle` и `pending`: важно для SSR и скелетонов |
| `execute` | `() => Promise<T \| null>` | повторный запуск, возвращает результат или `null` |

Булев `isLoading` выводят из `status` — `computed(() => status.value === 'pending')`, — чтобы не держать два источника правды.

## Паттерн useAsync

```ts
// composables/useAsync.ts
import { onScopeDispose, ref, shallowRef, type Ref } from 'vue'

export type AsyncStatus = 'idle' | 'pending' | 'success' | 'error'

export interface UseAsyncOptions<T> {
  immediate?: boolean
  onSuccess?: (data: T) => void
  onError?: (error: Error) => void
}

export interface UseAsyncReturn<T> {
  data: Ref<T | null>
  error: Ref<Error | null>
  status: Ref<AsyncStatus>
  execute: () => Promise<T | null>
}

export function useAsync<T>(
  task: (signal: AbortSignal) => Promise<T>,
  options: UseAsyncOptions<T> = {},
): UseAsyncReturn<T> {
  const { immediate = true, onSuccess, onError } = options

  const data = shallowRef<T | null>(null) as Ref<T | null>
  const error = ref<Error | null>(null)
  const status = ref<AsyncStatus>('idle')

  let controller: AbortController | null = null
  let callId = 0

  async function execute(): Promise<T | null> {
    controller?.abort() // отменяем предыдущий запуск
    controller = new AbortController()
    const id = ++callId
    status.value = 'pending'
    error.value = null

    try {
      const result = await task(controller.signal)
      if (id !== callId) return null // ответ устарел: гонку проиграли
      data.value = result
      status.value = 'success'
      onSuccess?.(result)
      return result
    } catch (e) {
      if (id !== callId) return null
      if (e instanceof DOMException && e.name === 'AbortError') return null
      const err = e instanceof Error ? e : new Error(String(e))
      error.value = err
      status.value = 'error'
      onError?.(err)
      return null
    }
  }

  onScopeDispose(() => controller?.abort()) // размонтирование отменяет запрос

  if (immediate) void execute()

  return { data, error, status, execute }
}
```

```ts
interface Post { id: number; title: string }

const { data, error, status, execute } = useAsync<Post[]>((signal) =>
  fetch('/api/posts', { signal }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
)

watch(() => props.query, execute) // смена фильтра перезапускает загрузку
```

`shallowRef` для `data` — сознательно: ответ API заменяется целиком, глубокая реактивность на массиве не нужна.

## Отмена через AbortController

Запрос отменяют три события: новый запуск, размонтирование и таймаут. Все три идут через один сигнал.

```ts
const controller = new AbortController()
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])

fetch('/api/slow', { signal })
```

`AbortError` — не ошибка приложения: его не показывают и не пишут в `error`. Отмена освобождает соединение раньше закрытия.

## Гонки запросов

Два быстрых изменения фильтра дают два запроса. Если ответ на первый придёт позже, он перезапишет свежие данные — классический race condition. Решение — не только `abort()`, но и номер вызова: abort не гарантирует, что ответ уже не в полёте.

Схема: как устаревший ответ отбрасывается по номеру вызова.

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant C as useAsync
    participant N as Сеть
    U->>C: execute(), запрос A
    C->>N: GET /api/items/1
    U->>C: execute(), запрос B
    C->>N: GET /api/items/2
    Note over C: callId = 2, ответ A уже не нужен
    N-->>C: ответ B
    C->>C: data = B, status success
    N-->>C: ответ A приходит позже
    C->>C: id устарел, ответ отброшен
```

Без проверки `id !== callId` пользователь увидит данные запроса A, хотя в поле уже введён запрос B. `AbortController` уменьшает вероятность, но не заменяет guard: ответ может прийти между `abort()` и фактическим закрытием.

## Suspense и паттерн useAsyncData

Есть два контракта, и их легко перепутать:

| Подход | Что возвращает | Кто рисует loading | SSR |
|---|---|---|---|
| `useAsync` | ref-ы и `execute` | компонент, через `status` | рендер не блокируется |
| top-level `await` | сами данные | `<Suspense>` (экспериментально) | блокирует рендер компонента |
| Nuxt `useAsyncData` | ref-ы, но сам awaitable | компонент или `Suspense` | данные попадают в payload |

Асинхронный композабл можно сделать «ожидаемым» — тогда его вызывают с `await` на верхнем уровне `<script setup>`:

```ts
// api/posts.ts
export interface Post { id: string; title: string }

export async function fetchPost(id: string): Promise<Post> {
  const res = await fetch(`/api/posts/${id}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<Post>
}
```

```vue
<script setup lang="ts">
import { fetchPost } from '@/api/posts'

const props = defineProps<{ id: string }>()
const post = await fetchPost(props.id) // компонент стал async-зависимостью
</script>

<template>
  <article>{{ post.title }}</article>
</template>
```

Такой компонент обязан находиться под `<Suspense>` (см. [[Top-level await]] и [[Suspense (Experimental)]]). В Nuxt предпочтителен `useAsyncData`: он возвращает те же ref-ы, но при `await` отдаёт данные в SSR-payload и не заставляет клиент запрашивать их повторно ([[Nuxt Fetching (useFetch, useAsyncData)]]).

## Очистка

- `onScopeDispose(() => controller.abort())` — обязательно: иначе после размонтирования запрос продолжит жить и попытается записать в `data` мёртвого компонента.
- Внутри `watch` — третий аргумент `onCleanup` или `onWatcherCleanup()` **до** первого `await` (см. [[Cleanup & onWatcherCleanup]]).
- Таймеры и интервалы polling — `clearInterval` в том же `onScopeDispose`.
- Не запускать запрос на этапе `setup()` в SSR без необходимости: он выполнится на сервере, а затем ещё раз на клиенте.

## Чек-лист

- [ ] Есть отдельные `idle` и `pending`, а не один `isLoading`.
- [ ] Ошибка сбрасывается при новом запуске, `AbortError` не показывается пользователю.
- [ ] Есть guard по номеру вызова, а не только `abort()`.
- [ ] `onScopeDispose` отменяет запрос и очищает таймеры.
- [ ] Тяжёлый ответ хранится в `shallowRef`.
- [ ] Для SSR выбран явный контракт: `useAsyncData`, top-level `await` под `Suspense` или запрос в `onMounted`.

## Связанное

- [[Composables (Vue Core)]] — базовая структура композабла.
- [[Cleanup & onWatcherCleanup]] — `onCleanup`, `AbortController` и отмена в вотчерах.
- [[Top-level await]] — async setup и Suspense.
- [[Suspense (Experimental)]] — статус и механика ожидания.
- [[Nuxt Fetching (useFetch, useAsyncData)]] — серверный контракт загрузки данных.
