---
type: internal
tags:
  - vue/internals
  - vue/internals/ssr
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Server-Side Rendering (SSR)]]"
---

# Render to String / Stream

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · renderToString.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/renderToString.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **Общий буфер для строки и стрима:** `SSRBuffer = (string | SSRBufferItem | Promise<any>)[]`; `createBuffer().push` склеивает подряд идущие строки в последний элемент, пока держится флаг `appendable` — это снижает число элементов массива.
- **Асинхронные границы** (`Suspense`, `defineAsyncComponent`) кладут в буфер не строку, а `Promise`/функцию-элемент.
- **`unrollBuffer`** итерирует буфер: строку отдаёт как есть, `Promise` — `await`-ит, вложенный массив — рекурсивно разворачивает; на этом цикле держится порядок HTML.
- **Стриминг** — тот же обход, но чанки уходят в Node/Web stream по мере разворачивания, без накопления полной строки (TTFB вместо буферизации).

## Визуализация

```mermaid
stateDiagram-v2
    [*] --> SyncRendering: Start Render
    SyncRendering --> BufferPush: Push static/sync HTML chunks
    SyncRendering --> AsyncComponentEncountered: encounters <AsyncComp>

    AsyncComponentEncountered --> AwaitPromise: Pause stream chunking
    AwaitPromise --> Resolved: Promise resolves
    Resolved --> SyncRendering: Resume rendering child tree

    BufferPush --> StreamDrain: Flush buffer to network
    StreamDrain --> SyncRendering
    SyncRendering --> [*]: Render Complete
```

## Списки исходного кода

- [`packages/server-renderer/src/renderToString.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/renderToString.ts)
- [`packages/server-renderer/src/renderToStream.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/renderToStream.ts) (Поддержка Node.js Streams)
- [`packages/server-renderer/src/renderToStream.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/renderToStream.ts) (Поддержка Web Streams API - Cloudflare Workers, Deno)

## Разбор реализации

Во Vue рендеринг абстрагирован через функцию `unrollBuffer`, которая обрабатывает асинхронные зависимости.

```typescript
// packages/server-renderer/src/render.ts (упрощенно)

export interface SSRBufferItem {
  (params?: any): void | Promise<any> // Асинхронные блоки
}
export type SSRBuffer = (string | SSRBufferItem | Promise<any>)[]

function createBuffer() {
  let appendable = false
  const buffer: SSRBuffer = []

  return {
    getBuffer(): SSRBuffer { return buffer },
    push(item: string | Promise<any>) {
      const isStringItem = typeof item === 'string'
      // Оптимизация: склеиваем подряд идущие строки в одну
      if (appendable && isStringItem) {
        buffer[buffer.length - 1] += item as string
      } else {
        buffer.push(item)
      }
      appendable = isStringItem
    }
  }
}
```

Когда рендерер встречает `Suspense` или `AsyncComponent`, он помещает `Promise` в буфер, вместо строки.

Функция резолва (`unrollBuffer`) итерируется по массиву:
1. Если элемент строка -> отправляет в стрим (или итоговую строку).
2. Если элемент `Promise` -> ждет выполнения (`await`), после чего рекурсивно "разворачивает" отрендеренный результат этого компонента.

```typescript
// Упрощенный цикл unrollBuffer
async function unrollBuffer(buffer: SSRBuffer) {
  let html = ''
  for (let i = 0; i < buffer.length; i++) {
    let item = buffer[i]
    if (item instanceof Promise) {
      item = await item // Ожидание асинхронного куска (Suspense)
    }
    if (typeof item === 'string') {
      html += item
    } else if (Array.isArray(item)) {
      html += await unrollBuffer(item) // Рекурсия для вложенных буферов
    }
  }
  return html
}
```

## Оптимизации и Edge Cases

1.  **Out-of-Order Streaming (Подводный камень):** Базовый стриминг во Vue является *In-Order*. Это значит, что если медленный асинхронный компонент находится в самом начале дерева (например, в Header), весь остальной стрим блокируется, ожидая его, даже если футер уже отрендерен. Современные фреймворки (Nuxt) могут применять продвинутые техники (out-of-order) с использованием Suspense границ, отправляя fallback HTML и затем "досылая" скрипты, заменяющие куски DOM, но на уровне базового `server-renderer` стрим линеен.
2.  **Backpressure (Противодавление):** При потоковом рендеринге `renderToStream` правильно обрабатывает сигналы от Node.js `stream.write()`. Если буфер сети переполнен (клиент медленно качает), рендерер приостанавливает генерацию дерева (yield'ит выполнение), чтобы не забить оперативную память сервера (OOM).
3.  **Web Streams API:** В последних версиях Vue добавлена нативная поддержка `ReadableStream` (Web Streams), что сделало Vue SSR first-class citizen для Edge-окружений (Cloudflare Workers, Vercel Edge, Deno), где нет модуля `stream` из Node.js.

## Связанное

- [[Server-Side Rendering (SSR)]]
