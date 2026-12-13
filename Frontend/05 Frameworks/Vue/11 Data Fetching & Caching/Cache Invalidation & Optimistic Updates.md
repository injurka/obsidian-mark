---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Cache Invalidation & Optimistic Updates

> [!info] Актуально на декабрь 2026: подходы не привязаны к версии; примеры на @tanstack/vue-query 5.108.7 и нативном `fetch`. ETag/If-None-Match — HTTP-семантика, одинаковая для REST и GraphQL поверх HTTP.

Кэш без инвалидации — это баг с отложенным срабатыванием: данные выглядят свежими и врут. Инвалидация отвечает на вопрос «когда перезапросить», оптимистичное обновление — «что показать, пока ответ не пришёл», откат — «что делать, если сервер отказал».

## Стратегии инвалидации

| Стратегия | Как работает | Когда применять |
|---|---|---|
| По ключу | пометить устаревшими записи с префиксом ключа | после собственных мутаций (90% случаев) |
| По тегам | записи помечаются тегами, мутация сбрасывает тег | когда ключи не совпадают с доменными сущностями |
| По времени | `staleTime`, `refetchInterval`, `refetchOnWindowFocus` | данные меняются независимо от клиента |
| По событию | SSE/WebSocket пушит изменение и патчит кэш | чаты, тикеты, дашборды реального времени |

В TanStack Query и Pinia Colada тегов нет — их роль играет иерархия ключей: `['orders']` покрывает `['orders', 'list']` и `['orders', 'detail', id]`. Если доменная сущность размазана по разным веткам (`['orders']` и `['dashboard', 'revenue']`), инвалидируй обе — или заведи общий префикс `['entities', 'orders']`.

```ts
queryClient.invalidateQueries({ queryKey: ['orders'] })              // всё поддерево
queryClient.invalidateQueries({ queryKey: ['orders'], exact: true }) // только точный ключ
queryClient.invalidateQueries({ queryKey: ['orders'], refetchType: 'none' }) // пометить без запроса
```

> [!tip] `refetchType: 'none'` полезен, когда данные обновятся позже пачкой: помечаем устаревшими, но не устраиваем шторм запросов.

## Оптимистичное обновление

Порядок действий всегда один: отменить конкурирующие запросы → снять снимок → записать оптимистичное значение → выполнить мутацию → при ошибке откатить → в конце ревалидировать.

```ts
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { patchOrder } from '@/api/orders'
import type { Order, OrderPatch } from '@/api/types'

const queryClient = useQueryClient()

export function usePatchOrder() {
  return useMutation({
    mutationFn: (patch: OrderPatch) => patchOrder(patch),

    onMutate: async (patch) => {
      const key = ['orders', 'detail', patch.id]
      // 1. гасим текущие запросы, иначе старый ответ перезапишет оптимизм
      await queryClient.cancelQueries({ queryKey: key })
      // 2. снимок для отката
      const previous = queryClient.getQueryData<Order>(key)
      // 3. мгновенный UI
      queryClient.setQueryData<Order>(key, (old) => (old ? { ...old, ...patch } : old))
      return { previous, key }
    },

    onError: (error, _patch, ctx) => {
      // 4. возвращаем снимок
      if (ctx) queryClient.setQueryData(ctx.key, ctx.previous)
      console.error('Не удалось сохранить заказ', error)
    },

    onSettled: () => {
      // 5. источник правды — сервер
      queryClient.invalidateQueries({ queryKey: ['orders'] })
    },
  })
}
```

> [!warning] Откат «вслепую» опасен: пока мутация летела, кэш мог обновить другой запрос. В конкурентных сценариях сравни текущее значение с оптимистичным и не применяй снимок, если запись уже чужая.

Что нельзя оптимистично обновлять: операции, где сервер генерирует идентификатор или сумму (создание заказа, оплата). Для них показывают «черновик» отдельным состоянием (`variables` у мутации, локальный `pending`-элемент), а не подменяют кэш списка.

## Разрешение конфликтов

| Модель | Механика | Риск |
|---|---|---|
| Last write wins | последний `PATCH` затирает всё | потеря чужих правок |
| Версия/`updatedAt` | клиент присылает версию, сервер отвечает 409 | нужно обрабатывать 409 в UI |
| Полевой merge (`PATCH` только изменённых полей) | конфликт возможен лишь по одному полю | сложнее API |
| Pessimistic lock | сервер держит блокировку | не масштабируется на веб |

```ts
// 409 Conflict: сервер вернул актуальную версию — показываем выбор
if (error instanceof ApiError && error.status === 409) {
  const current = error.payload as Order
  showConflictDialog({ mine: draft.value, theirs: current })
}
```

Стратегия по умолчанию для CRUD-форм — `PATCH` изменённых полей плюс `updatedAt` в ответе; полноценный UI слияния нужен только там, где двое реально правят одну запись.

## ETag и If-None-Match

Если сервер умеет отдавать `ETag`, клиент может не качать тело повторно: `304 Not Modified` дешевле любого JSON.

```ts
const etagCache = new Map<string, { etag: string; data: unknown }>()

export async function getConditional<T>(url: string): Promise<T> {
  const cached = etagCache.get(url)
  const res = await fetch(url, {
    headers: cached ? { 'If-None-Match': cached.etag } : {},
  })

  if (res.status === 304 && cached) return cached.data as T
  if (!res.ok) throw new ApiError(res.status, await res.text())

  const data = (await res.json()) as T
  const etag = res.headers.get('ETag')
  if (etag) etagCache.set(url, { etag, data })
  return data
}
```

`304` не содержит тела, поэтому закэшированные данные обязаны храниться на клиенте. `Cache-Control: no-cache` при этом разрешает кэширование с обязательной ревалидацией — это и есть «свежесть за счёт условного запроса».

## Offline-очередь

Мутации, сделанные без сети, складывают в очередь и проигрывают при восстановлении связи. Ключевая деталь — идемпотентность: повтор не должен создать вторую запись.

```ts
interface QueuedMutation {
  id: string          // он же Idempotency-Key
  url: string
  method: 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
}

const QUEUE_KEY = 'offline-queue'

function readQueue(): QueuedMutation[] {
  return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as QueuedMutation[]
}

export function enqueue(m: QueuedMutation) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify([...readQueue(), m]))
}

export async function flushQueue() {
  if (!navigator.onLine) return
  for (const m of readQueue()) {
    const res = await fetch(m.url, {
      method: m.method,
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': m.id },
      body: m.body ? JSON.stringify(m.body) : undefined,
    })
    if (!res.ok && res.status !== 409) return // 409 значит «уже применено»
    localStorage.setItem(QUEUE_KEY, JSON.stringify(readQueue().filter((x) => x.id !== m.id)))
  }
}
```

В браузере очередь можно проигрывать через Background Sync в service worker; см. [[Service Workers & PWA (Vite PWA)]]. Оптимистичные записи при этом должны быть помечены как «ожидают синхронизации», иначе пользователь не отличит сохранённое от отправленного.

## Схема: оптимистичная мутация с откатом

Схема показывает обе ветки: успех приводит к ревалидации, ошибка — к возврату снимка и сообщению пользователю.

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant M as useMutation
    participant K as Кэш
    participant S as Сервер
    U->>M: mutate(patch)
    M->>K: cancelQueries и снимок previous
    M->>K: setQueryData оптимистично
    K-->>U: UI сразу показывает новое
    M->>S: PATCH /orders/42
    alt успех
        S-->>M: Order 42 с новыми полями
        M->>K: invalidateQueries, рефетч
    else ошибка
        S-->>M: 409 Conflict
        M->>K: откат к previous
        K-->>U: прежние данные и сообщение об ошибке
    end
```

## Схема: выбор стратегии

Вторая схема — дерево решений: кто инициатор изменения и есть ли канал реального времени.

```mermaid
flowchart TD
    A["Данные изменились"] --> B{"Инициатор — этот клиент?"}
    B -->|"да"| C["Инвалидация по ключу после мутации"]
    B -->|"нет"| D{"Есть SSE или WebSocket?"}
    D -->|"да"| E["Точечный патч кэша по событию"]
    D -->|"нет"| F["staleTime, refetchOnWindowFocus или polling"]
    C --> G["Optimistic update для мгновенного UI"]
    G --> H["Rollback при ошибке"]
    E --> I["Инвалидация затронутых ключей"]
    F --> J["Ревалидация при следующем монтировании"]
```

## Связанное

- [[TanStack Query (Vue Query)]]
- [[Pinia Colada (Official Async State)]]
- [[Data Fetching Fundamentals]]
- [[Service Workers & PWA (Vite PWA)]]
- [[WebSockets, Socket.IO & SSE]]
