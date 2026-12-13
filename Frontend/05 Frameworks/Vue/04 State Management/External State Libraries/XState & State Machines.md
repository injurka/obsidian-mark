---
type: note
tags:
  - vue/state
  - vue/state/external
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# XState и конечные автоматы

Конечный автомат описывает состояние как набор явных узлов и переходов между ними. Это нужно там, где флагов становится больше двух-трёх и появляются комбинации, которых не должно существовать: «загружается» и «ошибка» одновременно, «оплачено» без «подтверждено». XState — самая зрелая реализация модели акторов для JS.

> [!info] Актуально на декабрь 2026: xstate 5.33.5, `@xstate/vue` 5.0.2 (peer-зависимость — xstate). API v5: `setup()`, `createActor()`, `fromPromise`, `fromCallback`.

## Когда автомат оправдан

| Признак | Обычный стор | Конечный автомат |
|---|---|---|
| 2–3 независимых флага | ✅ | избыточен |
| Статус — одно из 5+ значений с правилами перехода | ⚠️ | ✅ |
| Есть недостижимые/запрещённые комбинации | ❌ | ✅ (их нельзя выразить) |
| Переходы зависят от guard-условий | ⚠️ | ✅ |
| Нужны отмена, retry, таймауты, вложенные шаги | ❌ | ✅ |
| Долгие процессы с историей и возвратом назад | ❌ | ✅ |
| Форма на 40 полей с валидацией | ✅ (форма) | ❌ |

Типичные кандидаты: чекаут, онбординг, многошаговая загрузка файла, плеер, мастер настройки, диалог с ветвлениями.

## Модель акторов

- **Актор** — запущенный экземпляр логики: состояние (snapshot), почтовый ящик и адрес (`send`).
- **Machine** — декларативное описание логики: состояния, события, переходы, guards, actions.
- **`invoke`** — порождает дочернего актора (промис, колбэк, автомат) и следит за завершением. Акторы не разделяют память: общение только событиями, поэтому поток управления явный и тестируемый.

## `setup` и типизированная машина

```ts
// machines/checkout.ts
import { setup, assign, fromPromise } from 'xstate'

export interface CartItem {
  id: string
  title: string
  price: number
  qty: number
}

interface CheckoutContext {
  items: CartItem[]
  orderId: string | null
  error: string | null
}

type CheckoutEvent =
  | { type: 'SUBMIT' }
  | { type: 'RETRY' }
  | { type: 'BACK' }

export const checkoutMachine = setup({
  types: {
    context: {} as CheckoutContext,
    events: {} as CheckoutEvent,
    input: {} as { items: CartItem[] } | undefined,
  },
  guards: {
    hasItems: ({ context }) => context.items.length > 0,
  },
  actors: {
    createOrder: fromPromise(async ({ input }: { input: { items: CartItem[] } }) => {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: input.items }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return (await res.json()) as { id: string }
    }),
  },
}).createMachine({
  id: 'checkout',
  initial: 'review',
  context: ({ input }) => ({
    items: input?.items ?? [],
    orderId: null,
    error: null,
  }),
  states: {
    review: {
      on: {
        SUBMIT: { target: 'submitting', guard: 'hasItems' },
      },
    },
    submitting: {
      invoke: {
        src: 'createOrder',
        input: ({ context }) => ({ items: context.items }),
        onDone: {
          target: 'done',
          actions: assign({ orderId: ({ event }) => event.output.id }),
        },
        onError: {
          target: 'failed',
          actions: assign({ error: ({ event }) => String(event.error) }),
        },
      },
    },
    failed: {
      on: { RETRY: 'submitting', BACK: 'review' },
    },
    done: { type: 'final' },
  },
})
```

Схема: состояния машины чекаута из примера выше — промис-актор живёт внутри `submitting`, из `failed` два выхода, `done` финальный.

```mermaid
stateDiagram-v2
  state "review — проверка корзины" as review
  state "submitting — запрос createOrder" as submitting
  state "failed — ошибка API" as failed
  state "done — final" as done
  [*] --> review
  review --> submitting: SUBMIT при guard hasItems
  submitting --> done: onDone, assign orderId
  submitting --> failed: onError, assign error
  failed --> submitting: RETRY
  failed --> review: BACK
  done --> [*]
```

`setup()` даёт типы для контекста, событий, guards, actions и actors без ручных generic на каждом узле. В v5 результат промиса лежит в `event.output` (не `event.data`, как в v4).

## `fromPromise` и `fromCallback`

```ts
import { fromCallback } from 'xstate'

// промис-актор создаётся через fromPromise — пример createOrder в машине выше
// колбэк-актор: подписка на внешний источник (websocket, EventSource)
const socketListener = fromCallback(({ sendBack, receive }) => {
  const ws = new WebSocket('wss://example.com/feed')
  ws.onmessage = (e) => sendBack({ type: 'MESSAGE', data: JSON.parse(e.data) })
  receive((event) => {
    if (event.type === 'SEND') ws.send(JSON.stringify(event.payload))
  })
  return () => ws.close() // cleanup при выходе из состояния
})
```

`fromCallback` возвращает функцию очистки — она вызовется при выходе из состояния, которое держало актора. Это заменяет `onUnmounted` внутри машины.

## `@xstate/vue`

```vue
<script setup lang="ts">
import { useMachine } from '@xstate/vue'
import { checkoutMachine } from '@/machines/checkout'

const { snapshot, send } = useMachine(checkoutMachine)
</script>

<template>
  <section>
    <button
      v-if="snapshot.matches('review')"
      :disabled="!snapshot.can({ type: 'SUBMIT' })"
      @click="send({ type: 'SUBMIT' })"
    >
      Оплатить
    </button>
    <p v-else-if="snapshot.matches('submitting')">Отправляем заказ…</p>
    <p v-else-if="snapshot.matches('failed')">{{ snapshot.context.error }}</p>
    <button v-else-if="snapshot.matches('failed')" @click="send({ type: 'RETRY' })">Повторить</button>
    <p v-else-if="snapshot.matches('done')">Заказ {{ snapshot.context.orderId }} создан</p>
  </section>
</template>
```

- `useMachine(machine, options?)` — создаёт и запускает актора на время жизни компонента, останавливает при размонтировании.
- `useActorRef(logic, options?, observer?)` — только ref актора, без реактивного snapshot; `useSelector(actorRef, selector, compare?)` — подписка на часть snapshot без лишних ререндеров.
- `snapshot.can(event)` — проверка перехода с учётом guards, идеальна для `disabled`; `snapshot.matches('state')` и `snapshot.hasTag('busy')` — проверки состояния и тегов.

## Интеграция с Pinia

**1. Автомат управляет потоком, Pinia хранит данные домена.**

```ts
// stores/checkout.ts
import { defineStore } from 'pinia'
import { ref, shallowRef, onScopeDispose } from 'vue'
import { createActor } from 'xstate'
import { checkoutMachine } from '@/machines/checkout'

export const useCheckoutStore = defineStore('checkout', () => {
  const items = ref<CartItem[]>([]) // данные — в Pinia
  const actor = shallowRef(createActor(checkoutMachine).start()) // процесс — в автомате

  onScopeDispose(() => actor.value.stop())

  return { items, actor }
})
```

Данные в автомат попадают через `input` при создании актора или через `machine.provide`; событие «обнови корзину» описывается в самой машине.

**2. Автомат живёт в компоненте, а в Pinia только результат.** Проще и безопаснее для SSR: актор не попадает в сериализуемое состояние, а `onDone` пишет итог в стор.

```ts
const { snapshot, send } = useMachine(checkoutMachine, {
  input: { items: cart.items },
})
watch(() => snapshot.value.context.orderId, (id) => {
  if (id) cart.clear()
})
```

> [!warning] Не кладите `ActorRef` в `$state` Pinia: он не сериализуется, ломает SSR-гидрацию и попадает в devtools как мусор. Только `shallowRef` + `markRaw`, вне `state`.

## Инспектор

Инспектор (`@statelyai/inspect`) показывает граф переходов, последовательность событий и контекст на каждом шаге в отдельной вкладке stately.ai/inspect: подключите его через опцию `inspect` при создании актора. Это сильнее Vue Devtools для процесса, но это второй инструмент в отладке.

## Тестирование

Машина тестируется без Vue и без DOM: это чистый объект.

```ts
import { createActor, fromPromise } from 'xstate'
import { checkoutMachine } from './checkout'

it('уходит в failed при ошибке API', async () => {
  const failing = checkoutMachine.provide({
    actors: {
      createOrder: fromPromise(async () => {
        throw new Error('HTTP 500')
      }),
    },
  })
  const actor = createActor(failing, {
    input: { items: [{ id: '1', title: 'A', price: 100, qty: 1 }] },
  }).start()

  actor.send({ type: 'SUBMIT' })
  await new Promise((r) => setTimeout(r, 0)) // дождаться промиса-актора

  const snapshot = actor.getSnapshot()
  expect(snapshot.matches('failed')).toBe(true)
  expect(snapshot.context.error).toContain('500')
})
```

Подмена зависимостей через `machine.provide({ actors, guards, actions })` делает тест детерминированным: сеть и таймеры не нужны.

## Стоимость

| Плюс | Минус |
|---|---|
| Невозможные состояния невыразимы | Порог входа: акторы, guards, `invoke` |
| Поток управления читается как схема | Много кода для простых случаев |
| Guards и side effects в одном месте | Дополнительный бандл (десятки килобайт) |
| Машина тестируется изолированно | Отдельный инспектор, не Vue Devtools |
| Визуализация графа | Типы `setup()` многословны |
| Легко добавить retry/timeout/history | Команде нужно договориться о модели |

Правило: автомат вводится на **один сложный процесс**, а не на приложение целиком. Соседство с Pinia нормальное: Pinia — данные, XState — процесс.

## Связанное

- [[Pinia]]
- [[State Management Patterns]]
- [[Forms & Validation (VeeValidate, FormKit, Zod)]]
- [[Nanostores]]
- [[Shared State with Composables]]
