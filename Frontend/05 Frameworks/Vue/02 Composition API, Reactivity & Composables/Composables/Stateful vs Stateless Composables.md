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

# Stateful vs Stateless Composables

Композаблы делятся по одному признаку: владеет ли функция **изменяемым состоянием**. Stateless-композабл — функция от входов к реактивным выходам, у него нет собственного `ref`, который переживает вызов. Stateful-композабл держит состояние, эффекты и время жизни; от того, где это состояние создаётся, зависят SSR, тесты и HMR.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). `effectScope` — с 3.2, `onScopeDispose(fn, failSilently)` — с 3.5; `createSharedComposable` и `createInjectionState` — VueUse 15.1.0.

## Stateless: логика без владения состоянием

Признак: все значения либо приходят аргументами, либо выводятся `computed`. Внутренний `ref`, который кто-то может изменить, отсутствует.

```ts
// composables/usePriceFormat.ts
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'

export function usePriceFormat(
  price: MaybeRefOrGetter<number>,
  currency = 'RUB',
): ComputedRef<string> {
  return computed(() =>
    new Intl.NumberFormat('ru-RU', { style: 'currency', currency }).format(toValue(price)),
  )
}
```

```ts
const { price } = useCart()
const formatted = usePriceFormat(price) // пересчитывается вместе с price
```

Тонкость: `computed` — это эффект, он регистрируется в scope и освобождается вместе с ним. «Stateless» здесь означает «нет собственного изменяемого состояния», а не «нет реактивности вообще».

Если реактивность не нужна, композабл вообще не нужен — достаточно чистой функции:

```ts
export function formatPrice(value: number, currency = 'RUB'): string {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency }).format(value)
}
```

Stateless-композаблы безопасны на SSR, тривиально тестируются и не переживают компонент. Их слабое место — отсутствие общего состояния: два вызова не знают друг о друге.

## Stateful: фабрика с состоянием

Признак: внутри создаются `ref`/`reactive`, вотчеры, таймеры, подписки. Каждый вызов даёт независимый инстанс.

```ts
// composables/useDisclosure.ts
import { ref } from 'vue'

export function useDisclosure(initial = false) {
  const isOpen = ref(initial)

  const open = () => { isOpen.value = true }
  const close = () => { isOpen.value = false }
  const toggle = () => { isOpen.value = !isOpen.value }

  return { isOpen, open, close, toggle } // состояние + действия
}
```

```ts
const modal = useDisclosure()
const mobileMenu = useDisclosure()
// два независимых флага: открытие меню не открывает модалку
```

Именование подсказывает контракт: `useX()` создаёт инстанс на вызов, `createX()` — фабрика, владение которой забирает вызывающий (её результат можно передать через `provide`). Функционально это одно и то же, разница в ожиданиях читателя.

## Три уровня владения

| | Stateless | Stateful-фабрика | Module-scope синглтон |
|---|---|---|---|
| Что хранит | ничего изменяемого | состояние на каждый вызов | одно на весь модуль |
| Время жизни | scope вызывающего | scope вызывающего | жизнь JS-модуля |
| Независимость | полная | полная | нет, все видят одно |
| SSR | безопасен | безопасен, если state внутри | протекает между запросами |
| Тесты | прямой вызов | чистый инстанс в каждом тесте | нужен `vi.resetModules()` |
| HMR | нечего терять | создаётся заново | дубли инстанса до перезагрузки |
| Пример | `usePriceFormat` | `useDisclosure` | `useAuth` с общим `ref` |

## Module-scope singleton и его риски

```ts
// ⚠️ один ref на весь бандл: это уже стор, только без инфраструктуры
const user = ref<User | null>(null)

export function useCurrentUser() {
  return { user }
}
```

| Риск | Что происходит |
|---|---|
| SSR | модуль вычисляется один раз на процесс Node: второй запрос увидит пользователя первого (cross-request state pollution) |
| Тесты | состояние переживает `beforeEach`, тесты начинают влиять друг на друга |
| HMR | Vite пересоздаёт модуль, старые компоненты держат прежний `ref` — в приложении два «стора» |
| Дубли бандла | пакет подключён дважды (микрофронтенд, разные версии) — снова два независимых стора |

```ts
// ✅ фабрика: состояние принадлежит тому, кто её вызвал
export function createUserState(initial: User | null = null) {
  return { user: ref(initial) }
}

// в серверном энтри (Nuxt / SSR-плагин) — новый инстанс на запрос
const userState = createUserState()
app.provide(userKey, userState)
```

Правило: синглтон допустим для состояния, которое действительно одно на приложение и не содержит данных пользователя (тема, локаль, размер сайдбара). Всё остальное — фабрика, `provide` или Pinia (подробнее — [[Shared State with Composables]]).

## effectScope: время жизни вне компонента

Композабл, созданный в компоненте, получает scope автоматически. Композабл, созданный в плагине, воркере или фабрике стора, — нет: его `watch`/`watchEffect` никто не остановит.

```ts
import { effectScope, onScopeDispose, ref } from 'vue'

export function createTicker(intervalMs = 1000) {
  const ticks = ref(0)
  const scope = effectScope() // контейнер эффектов

  scope.run(() => {
    const id = setInterval(() => { ticks.value++ }, intervalMs)
    onScopeDispose(() => clearInterval(id)) // сработает на scope.stop()
  })

  return {
    ticks,
    stop: () => scope.stop(),
  }
}
```

```ts
const ticker = createTicker()
ticker.ticks.value // 0, 1, 2...
ticker.stop()      // таймер и все эффекты scope остановлены
```

- `effectScope(true)` создаёт detached-scope: он не умрёт вместе с родительским. Нужен для долгоживущих подписок, но требует ручного `stop()`.
- Эффекты, созданные **после** `await`, в scope не попадают — регистрировать их нужно синхронно.
- В VueUse ту же задачу решают `createSharedComposable` (один инстанс на приложение с автоматическим scope) и `createInjectionState` (инстанс на поддерево).

Схема: жизненный цикл stateful-композабла и точка, где освобождаются эффекты.

```mermaid
stateDiagram-v2
    state "Создан" as Created
    state "Активен" as Active
    state "Остановлен" as Disposed
    [*] --> Created: вызов useX или createX
    Created --> Active: setup смонтирован
    Active --> Active: реактивные обновления
    Active --> Disposed: unmount компонента или scope.stop()
    Disposed --> [*]
```

## Когда какой

- **Stateless** — форматирование, вычисления, маппинг данных, обёртка над `computed`. Если состояние не нужно, не создавайте его.
- **Stateful-фабрика** — локальный UI-стейт (модалки, дроверы, табы), состояние одного экземпляра виджета, инстанс на запрос в SSR.
- **Синглтон** — только глобальные настройки без пользовательских данных и только если Pinia действительно избыточна.
- **Pinia** — общее состояние с devtools, плагинами, SSR-сериализацией и историей.

## Связанное

- [[Composables (Vue Core)]] — базовая механика композаблов.
- [[Effect Scope & onScopeDispose]] — `effectScope`, detached-scope, очистка.
- [[Shared State with Composables]] — синглтоны, `useAuth` и переход на Pinia.
- [[Rules for Composables]] — правила аргументов и возврата.
- [[Testing Composables]] — как тестировать stateful-композаблы изолированно.
