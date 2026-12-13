---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Pagination & Infinite Queries

> [!info] Актуально на декабрь 2026: @tanstack/vue-query 5.108.7 (`useInfiniteQuery` с обязательным `initialPageParam`), @tanstack/vue-virtual 3.13.60.

Пагинация — это контракт с сервером о том, как резать данные, и контракт с кэшем о том, как их склеивать. Ошибка на любом из уровней даёт дубли, пропуски элементов или «прыгающий» список при возврате назад.

## offset/limit vs cursor

| Свойство | `offset`/`limit` | cursor (keyset) |
|---|---|---|
| Стабильность при вставке новых записей | элементы съезжают, возможны дубли | стабильно |
| Стоимость на глубине | растёт с offset (БД читает и отбрасывает) | O(log n) по индексу |
| Произвольная страница N | да | нет, только вперёд/назад |
| Требования к серверу | `ORDER BY` + `LIMIT` | уникальный составной ключ сортировки |
| Ключ кэша | номер страницы | значение курсора |

`offset` годится для админских таблиц с переходом на страницу и небольшим объёмом. Ленты, чаты и «показать ещё» — только cursor.

## Keyset-пагинация

Курсор — это позиция в отсортированном наборе, а не смещение. Сортировка должна быть уникальной, иначе на равных значениях элементы потеряются или продублируются.

```sql
-- сортировка по (created_at DESC, id DESC) — уникальная пара
SELECT id, created_at, total
FROM orders
WHERE (created_at, id) < ($1, $2)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Сервер возвращает `items` и `nextCursor` (последняя пара, закодированная в строку) либо `null`, если выборка кончилась. Клиент не считает страницы — он просто передаёт курсор обратно.

```ts
interface Page<T> {
  items: T[]
  nextCursor: string | null
}
```

## useInfiniteQuery

```ts
import { computed, ref } from 'vue'
import { useInfiniteQuery } from '@tanstack/vue-query'
import { getOrders } from '@/api/orders'
import type { Order } from '@/api/types'

const status = ref<string | null>(null)

const {
  data,
  isPending,
  isFetchingNextPage,
  hasNextPage,
  fetchNextPage,
} = useInfiniteQuery({
  queryKey: computed(() => ['orders', 'feed', { status: status.value }]),
  queryFn: ({ pageParam, signal }) =>
    getOrders({ cursor: pageParam, status: status.value }, { signal }),
  initialPageParam: null as string | null,
  getNextPageParam: (lastPage) => lastPage.nextCursor, // null => hasNextPage false
  staleTime: 30_000,
})

const orders = computed(() => data.value?.pages.flatMap((p) => p.items) ?? [])
```

Что важно:

- `data.pages` — массив ответов, `data.pageParams` — массив курсоров. Плоский список собирается `flatMap` на уровне компонента.
- `initialPageParam` обязателен в v5: без него TypeScript не выведет тип `pageParam`.
- `getNextPageParam` возвращает `undefined`/`null`, когда страниц больше нет.
- `fetchNextPage()` дедуплицируется: два вызова подряд не создадут два запроса.
- Инвалидация ключа `['orders', 'feed']` сбрасывает **все** страницы и грузит первую заново.

```vue
<template>
  <div v-if="isPending">Загрузка…</div>
  <ul v-else>
    <li v-for="order in orders" :key="order.id">{{ order.total }}</li>
  </ul>
  <button v-if="hasNextPage" :disabled="isFetchingNextPage" @click="fetchNextPage()">
    {{ isFetchingNextPage ? 'Загрузка…' : 'Показать ещё' }}
  </button>
</template>
```

## Ограничение объёма кэша

Список на 5000 элементов в памяти — это и память, и время реактивности. У `useInfiniteQuery` есть `maxPages`: при превышении старые страницы выбрасываются (полезно для ленты, где важно только «свежее»).

```ts
useInfiniteQuery({
  queryKey: ['feed'],
  queryFn: ({ pageParam }) => getFeed(pageParam),
  initialPageParam: null as string | null,
  getNextPageParam: (last) => last.nextCursor,
  maxPages: 5, // держим 5 страниц, остальные уходят из кэша
})
```

## Сохранение позиции скролла

Кэш данных сам по себе не возвращает прокрутку: браузер восстанавливает `scrollY` только при переходах «назад/вперёд».

```ts
// router/index.ts
import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition        // back/forward
    return { top: 0 }                               // обычный переход
  },
})
```

Для списка, который живёт в кэше, но открывается как новый маршрут, позицию запоминают вручную: сохранять `scrollY` при `onBeforeUnmount` и восстанавливать после `nextTick()` (когда данные из кэша отрисованы).

```ts
const positions = new Map<string, number>()

function save(key: string) {
  positions.set(key, window.scrollY)
}

function restore(key: string) {
  requestAnimationFrame(() => window.scrollTo({ top: positions.get(key) ?? 0 }))
}
```

> [!warning] Не восстанавливай скролл до того, как список отрисован: высота документа ещё нулевая, и `scrollTo` уедет в 0. Жди `nextTick()` плюс кадр анимации.

## Виртуализация

Infinite query решает «откуда данные», виртуализация — «сколько DOM». Держать 2000 `<li>` в документе бессмысленно: рендерь только видимые элементы и буфер.

```ts
import { useVirtualizer } from '@tanstack/vue-virtual'
import { computed, ref } from 'vue'

const parent = ref<HTMLElement | null>(null)

const virtualizer = useVirtualizer({
  count: computed(() => orders.value.length),
  getScrollElement: () => parent.value,
  estimateSize: () => 64,
  overscan: 8,
})
```

Ключевой момент: `count` должен расти по мере подгрузки, а позиция скролла — сохраняться при добавлении страниц. Если список перерисовывается с новым массивом, ключи элементов обязаны быть стабильными (`order.id`), иначе Vue пересоздаст DOM и виртуализатор потеряет измерения.

## Схема: подгрузка страниц

Схема показывает, как связаны скролл, `fetchNextPage` и курсор: следующая страница запрашивается ровно один раз и только если курсор есть.

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant L as Список
    participant Q as useInfiniteQuery
    participant S as API
    U->>L: скролл к концу
    L->>Q: fetchNextPage()
    Q->>S: GET /orders?cursor=abc
    S-->>Q: items + nextCursor
    Q-->>L: data.pages = [p1, p2]
    Note over Q: hasNextPage false, если nextCursor null
    U->>L: возврат назад
    L->>Q: подписка на тот же ключ
    Q-->>L: все страницы из кэша, без запроса
```

## Схема: ключи кэша страниц

Вторая схема — почему смена фильтра не должна смешиваться с уже загруженными страницами: параметры входят в ключ, курсоры живут внутри одной записи кэша.

```mermaid
flowchart TD
    A["Фильтр: status, поиск"] --> B["Ключ: orders, feed, фильтр"]
    B --> C["Запись кэша: pages и pageParams"]
    C --> D["Страница 1: nextCursor = c1"]
    D --> E["Страница 2: nextCursor = c2"]
    E --> F["Страница 3: nextCursor = null"]
    A -->|"фильтр изменился"| G["Новый ключ, отдельная запись"]
    G --> H["Старый ключ живёт до gcTime"]
```

## Связанное

- [[TanStack Query (Vue Query)]]
- [[Virtual Scrolling & Large Lists]]
- [[Route Meta Fields & Scroll Behavior]]
- [[Cache Invalidation & Optimistic Updates]]
- [[Data Fetching Fundamentals]]
