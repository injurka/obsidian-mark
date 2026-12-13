---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# WebSockets, Socket.IO & SSE

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), `socket.io-client` 4.x. Нативный `WebSocket` и `EventSource` — часть платформы: версий нет, есть ограничения браузеров. Лимит 6 SSE-соединений на origin существует только в HTTP/1.1.

Три способа получать данные в реальном времени: **WebSocket** (двусторонний канал), **Socket.IO** (надстройка с комнатами, ack и fallback) и **SSE** (`EventSource` — односторонний поток текстовых событий поверх HTTP). В Vue каждый оборачивается в композабл, который обязан закрыть соединение при размонтировании и переподключиться с backoff.

## WebSocket API

```ts
const socket = new WebSocket('wss://api.example.com/live')

socket.onopen = () => socket.send(JSON.stringify({ type: 'subscribe', topic: 'prices' }))
socket.onmessage = (event) => console.log(JSON.parse(event.data)) // data: string | Blob | ArrayBuffer
socket.onclose = (event) => console.log(event.code, event.reason, event.wasClean)
```

- Конструктор не умеет заголовков: авторизация — cookie, query-параметр или первое сообщение после `open`.
- Переподключения нет: `onclose` — просто событие, цикл reconnect пишешь сам.

## SSE: EventSource

```ts
const source = new EventSource('/api/events', { withCredentials: true })

source.addEventListener('price', (event) => {
  updatePrice(JSON.parse(event.data)) // event.data, event.lastEventId, event.type
})

source.onerror = () => {
  if (source.readyState === EventSource.CLOSED) console.warn('поток закрыт')
  // иначе EventSource переподключится сам
}

source.close() // обязательно при уходе со страницы
```

Формат ответа — `text/event-stream`, события разделяются пустой строкой:

```text
retry: 3000
id: 42
event: price
data: {"symbol":"BTC","value":64210}
```

- Браузер переподключается **автоматически** с задержкой из `retry:` (по умолчанию ~3 с) и присылает `Last-Event-ID: 42` — сервер досылает пропущенное.
- В `EventSource` нет `Authorization`: авторизация cookie или короткоживущим токеном в query.
- В HTTP/1.1 браузер держит ~6 соединений на origin, в HTTP/2 потоки мультиплексируются — десяток вкладок с SSE перестаёт упираться в лимит.

## Socket.IO

```ts
import { io, type Socket } from 'socket.io-client'

const socket: Socket = io('https://api.example.com', {
  auth: { token: accessToken }, // уходит в handshake, а не в URL
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelayMax: 10_000,
})

socket.on('connect', () => socket.emit('room:join', { roomId: 'prices' }))
socket.on('prices:update', (payload) => console.log(payload))
socket.on('connect_error', (err) => {
  if (err.message === 'unauthorized') {
    socket.auth = { token: freshToken() } // обновили токен — переподключаемся
    socket.connect()
  }
})
```

- Комнаты: `socket.join('room')` на сервере, `io.to('room').emit(...)` для broadcast.
- Ack: `socket.emit('msg', data, (res) => ...)`, с таймаутом — `socket.timeout(5000).emit('msg', data, (err, res) => ...)`.
- Это **свой протокол** поверх Engine.IO с собственным ping/pong и fallback на long-polling: с нативным WS-сервером на Go/Rust клиент Socket.IO не совместим.

## Что выбрать

| Критерий | WebSocket | Socket.IO | SSE |
|---|---|---|---|
| Направление | двустороннее | двустороннее | server → client |
| Переподключение | писать самому | встроенное, с backoff | встроенное |
| Когда брать | свой протокол, бинарь | комнаты и ack из коробки | лента событий, прогресс |

События в одну сторону — **SSE**, интерактивный обмен и комнаты — **Socket.IO**, минимум оверхеда и свой протокол — **чистый WebSocket**.

## Авторизация соединения

| Транспорт | Рабочие способы | Чего избегать |
|---|---|---|
| WebSocket | cookie (same-origin), первое сообщение `auth` | токен в query — попадёт в логи и Referer |
| Socket.IO | `auth: { token }` в handshake, cookie | долгоживущий токен в URL |
| SSE | cookie, одноразовый токен в query | `Authorization` — браузер его не пошлёт |

Cookie для WS требует `SameSite=None; Secure` при кросс-домене, а сам handshake CSRF-токен не проверяет. Сервер валидирует токен **до** подписки на комнаты и проверяет права на каждое сообщение.

## Heartbeat и reconnect

Схема: полный цикл соединения — handshake, авторизация, heartbeat и восстановление после обрыва с досылкой пропущенных событий.

```mermaid
sequenceDiagram
  participant C as Клиент
  participant S as Сервер
  C->>S: HTTP Upgrade
  S-->>C: 101 Switching Protocols
  C->>S: auth с токеном
  S-->>C: auth ok
  C->>S: ping
  S-->>C: pong
  Note over C,S: сеть пропала, сработал onclose
  C->>C: backoff с jitter
  C->>S: reconnect
  C->>S: resume lastId 42
  S-->>C: события 43..47
```

- **Heartbeat.** Ping-кадры из JS не отправить, поэтому приложение шлёт `{"type":"ping"}` каждые 25–30 с и ждёт `pong`. Два пропущенных pong — соединение мёртвое: закрывай и переподключайся, иначе мобильная сеть «повесит» сокет без `close`.
- **Backoff.** `min(max, base * 2^attempt)` плюс jitter 10–30 %, иначе после падения сервера все клиенты придут одновременно.
- **Resync.** После reconnect отправь `lastId` и получи пропущенное либо перечитай снапшот; повторная отправка должна быть идемпотентной (`clientMessageId` и дедуп на сервере).
- **Фон.** На `document.hidden`/`offline` соединение закрывают, на `online`/`visibilitychange` открывают заново.

## Композабл useSocket

```ts
// src/composables/useSocket.ts
import { onScopeDispose, ref } from 'vue'

interface Options<T> {
  url: string | (() => string)
  onMessage?: (data: T) => void
  resume?: () => Record<string, unknown> // что отправить после reconnect
}

export function useSocket<T extends { type?: string }>({ url, onMessage, resume }: Options<T>) {
  const status = ref<'idle' | 'connecting' | 'open' | 'closed'>('idle')
  let socket: WebSocket | null = null
  let heartbeat: ReturnType<typeof setInterval> | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  let closedByUs = false

  function connect() {
    if (socket && socket.readyState <= WebSocket.OPEN) return
    clearTimeout(retry)
    status.value = 'connecting'
    socket = new WebSocket(typeof url === 'function' ? url() : url)

    socket.onopen = () => {
      status.value = 'open'
      attempt = 0
      const payload = resume?.()
      if (payload) socket?.send(JSON.stringify(payload))
      heartbeat = setInterval(() => socket?.send('{"type":"ping"}'), 25_000)
    }

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data) as T
      if (data.type !== 'pong') onMessage?.(data)
    }

    socket.onclose = () => {
      clearInterval(heartbeat)
      status.value = 'closed'
      if (closedByUs) return
      const base = Math.min(15_000, 500 * 2 ** attempt++)
      retry = setTimeout(connect, base + Math.random() * base * 0.3) // backoff + jitter
    }
  }

  function close() {
    closedByUs = true
    clearInterval(heartbeat)
    clearTimeout(retry)
    socket?.close(1000, 'unmounted')
  }

  onScopeDispose(close) // соединение живёт ровно столько же, сколько scope

  return { status, connect, close }
}
```

```ts
const { status, connect } = useSocket<PriceMessage>({
  url: () => `wss://api.example.com/live?room=${roomId.value}`,
  onMessage: (msg) => { if (msg.type === 'price') prices.value[msg.symbol] = msg.value },
})
onMounted(connect) // соединение открываем по действию, а не в setup
```

> [!warning] Сокет, созданный в `setup()` без очистки, оставит живое соединение после каждого перехода по маршруту. Открывай в `onMounted`/по действию, закрывай в `onScopeDispose`. Reconnect по `setInterval` без backoff даёт шторм запросов после падения сервера, а `onclose` не приходит на мёртвых мобильных сокетах — нужен heartbeat.

## Связанное

- [[Composables (Vue Core)]] — как правильно писать композаблы с очисткой.
- [[Effect Scope & onScopeDispose]] — механика `onScopeDispose` и зон действия.
- [[Authentication & Authorization]] — токены и cookie в реальном времени.
- [[TanStack Query (Vue Query)]] — инвалидация кэша по событиям сокета.
- [[Web Workers & Comlink]] — второй канал фоновой работы без влияния на UI.
