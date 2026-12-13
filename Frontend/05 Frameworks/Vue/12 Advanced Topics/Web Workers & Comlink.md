---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Web Workers & Comlink

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vite 8.4.2 (Rolldown), Comlink 4.x. `?worker` и `new Worker(new URL(...))` — стабильные возможности Vite; типы для них даёт `vite/client`.

**Web Worker** — отдельный поток JS со своей очередью событий и без доступа к DOM. Нужен там, где вычисления блокируют main thread: пока он занят, страница не реагирует на клики, не скроллится и не перерисовывается. Воркер забирает CPU-работу, общение идёт сообщениями через `postMessage` (structured clone), а **Comlink** прячет протокол за `async`-прокси: `await api.search(...)` вместо ручной машины сообщений.

## Зачем: main thread — единственный поток отрисовки

| Работа | Где | Почему |
|---|---|---|
| Парсинг 20 МБ JSON | worker | `JSON.parse` держит поток секундами |
| Поиск по 100k строк | worker | O(n) на каждый ввод — лаги ввода |
| Хеширование, физика, сжатие | worker | чистый CPU, `crypto.subtle` доступен |
| Рендер canvas | `OffscreenCanvas` в worker | DOM не нужен |

Воркер оправдан, когда есть **счётный** код на 50+ мс: `fetch` и чтение файлов и так не блокируют поток.

Схема: цепочка вызовов от компонента до расчёта в воркере; обратно через границу потоков возвращается `Promise` с результатом (structured clone).

```mermaid
flowchart TD
  A["Компонент"] --> B["useWorker"]
  B --> C["Comlink.wrap"]
  C -->|"вызов и аргументы"| D["Comlink.expose"]
  D --> E["Расчёт в воркере"]
```

## Создание воркера в Vite

```ts
// рекомендуемый способ: Vite видит new URL(...) и собирает отдельный чанк
const worker = new Worker(new URL('./workers/scan.ts', import.meta.url), { type: 'module' })
```

```ts
// альтернатива: суффикс ?worker — default export это конструктор
import ScanWorker from './workers/scan?worker'
const worker = new ScanWorker()
```

| Вариант | Что даёт | Когда |
|---|---|---|
| `new Worker(new URL('./w.ts', import.meta.url), { type: 'module' })` | стандартный синтаксис, ESM-воркер | по умолчанию |
| `import W from './w?worker'` | конструктор, отдельный чанк | нужен контроль над сборкой |
| `'./w?sharedworker'` | конструктор `SharedWorker` | общий воркер на вкладки |

`new URL()` и опции должны быть **статическими литералами**: динамический путь Vite не проанализирует. `worker.format` по умолчанию `'iife'`; если в воркере нужны `import` — выставь `worker: { format: 'es' }`.

## postMessage и structured clone

| Клонируется | Не клонируется |
|---|---|
| объекты/массивы, примитивы, `Date`, `RegExp`, `Map`, `Set` | функции, классы с методами |
| `ArrayBuffer`, TypedArray, `Blob`, `File`, `ImageData` | DOM-узлы, `window` |
| `Error` (теряется стек) | `Symbol`, `WeakMap`, `WeakSet` |
| `MessagePort`, `ReadableStream` (только transfer) | getters/setters, прототип класса |

```ts
// ❌ класс теряет прототип: instance.method не существует в воркере
worker.postMessage({ doc: new DocumentModel() })

// ✅ передаём данные, логику держим в воркере
worker.postMessage({ doc: { id, blocks: doc.blocks } })
```

```ts
// worker: типизация через lib webworker
/// <reference lib="webworker" />
declare const self: DedicatedWorkerGlobalScope

self.onmessage = (event: MessageEvent<{ id: number, text: string }>) => {
  const { id, text } = event.data
  self.postMessage({ id, words: text.trim().split(/\s+/).length })
}
```

Воркеру доступны `fetch`, `caches`, IndexedDB, `crypto.subtle`, `OffscreenCanvas`, `WebGPU`; недоступны DOM, `localStorage`, `alert`.

## Comlink

```ts
// src/workers/search.worker.ts
import * as Comlink from 'comlink'

const api = {
  search(lines: string[], query: string): string[] {
    const needle = query.toLowerCase()
    return lines.filter((line) => line.toLowerCase().includes(needle))
  },
}

export type SearchApi = typeof api
Comlink.expose(api) // весь объект становится удалённым API
```

Что умеет Comlink: методы возвращают `Promise`, ошибки пробрасываются как исключения; функции можно передавать (они проксируются, ценой round-trip); `Comlink.transfer(value, [buffer])` — передача владения; `api[Comlink.releaseProxy]()` и `worker.terminate()` — освобождение ресурсов; `Comlink.windowEndpoint(window)` — общение с iframe. Использование — как в примере с композаблом ниже: `Comlink.wrap<SearchApi>(new SearchWorker())` и обычный `await api.search(...)`.

## Transferable objects

Копирование 50 МБ `ArrayBuffer` — десятки миллисекунд и двойная память. Передача владения не копирует ничего: буфер «переезжает» целиком.

```ts
const buffer = new ArrayBuffer(64 * 1024 * 1024)
worker.postMessage({ buffer }, [buffer])
console.log(buffer.byteLength) // 0 — в main thread буфер отсоединён
```

То же через Comlink — `Comlink.transfer(buffer, [buffer])`. Transferable: `ArrayBuffer`, `MessagePort`, `ImageBitmap`, `OffscreenCanvas`, `ReadableStream`/`WritableStream`, `AudioData`/`VideoFrame`. После передачи оригинал непригоден.

## Отмена задач

В `Worker` нет `abort()`. Варианты: `worker.terminate()` (жёстко, состояние теряется, новый воркер стартует заново), протокол с `id` и флагом отмены, либо `AbortSignal` через `MessagePort`.

```ts
type InMessage =
  | { type: 'start', id: number, lines: string[], query: string }
  | { type: 'cancel', id: number }

const cancelled = new Set<number>()

self.onmessage = (event: MessageEvent<InMessage>) => {
  const msg = event.data
  if (msg.type === 'cancel') return void cancelled.add(msg.id)

  const needle = msg.query.toLowerCase()
  for (let i = 0; i < msg.lines.length; i++) {
    if (cancelled.delete(msg.id)) return void self.postMessage({ type: 'cancelled', id: msg.id })
    if (msg.lines[i].toLowerCase().includes(needle)) self.postMessage({ type: 'hit', id: msg.id, index: i })
  }
  self.postMessage({ type: 'done', id: msg.id })
}
```

## SharedWorker

`SharedWorker` один на origin и живёт, пока открыта хотя бы одна вкладка: общий кэш, единое WebSocket-соединение, координация вкладок. Общение — через `worker.port`.

```ts
const shared = new SharedWorker(new URL('./workers/shared.ts', import.meta.url), { type: 'module' })
shared.port.start()
shared.port.postMessage({ type: 'subscribe', topic: 'prices' })
shared.port.onmessage = (event) => console.log(event.data)
```

Ограничения: в Safari поддержка появилась позже, чем в Chromium (проверь перед продакшеном), а отладка хуже.

## Пример: воркер + композабл useWorker

```ts
// src/composables/useSearchWorker.ts
import { onScopeDispose, ref, shallowRef } from 'vue'
import * as Comlink from 'comlink'
import SearchWorker from '@/workers/search.worker?worker'
import type { SearchApi } from '@/workers/search.worker'

export function useSearchWorker() {
  const worker = new SearchWorker()
  const api = Comlink.wrap<SearchApi>(worker)

  const results = shallowRef<string[]>([])
  const error = ref<string | null>(null)
  let requestId = 0

  async function search(lines: string[], query: string) {
    const current = ++requestId
    if (!query.trim()) return void (results.value = [])
    error.value = null
    try {
      const hits = await api.search(lines, query)
      if (current === requestId) results.value = hits // устаревший ответ отбрасываем
    } catch (e) {
      if (current === requestId) error.value = e instanceof Error ? e.message : 'worker failed'
    }
  }

  onScopeDispose(() => {
    api[Comlink.releaseProxy]()
    worker.terminate()
  })

  return { results, error, search }
}
```

Композабл обязан закрывать воркер в `onScopeDispose`, иначе при каждом переходе по маршруту остаётся живой поток и утечка памяти.

> [!warning] Воркер в dev и в prod — разные файлы. Ошибка «воркер не найден» почти всегда означает нестатический `new URL()` или неверный `worker.format`.

## Связанное

- [[Composables (Vue Core)]] — правила жизненного цикла композаблов.
- [[Effect Scope & onScopeDispose]] — почему очистка ресурсов привязана к scope.
- [[Service Workers & PWA (Vite PWA)]] — второй тип воркера: сетевой прокси, а не вычисления.
- [[Performance Optimization]] — как измерить, что узкое место действительно в main thread.
- [[Vite & Rolldown]] — как Vite собирает воркеры и что делает `worker.format`.
