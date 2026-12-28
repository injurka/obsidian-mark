---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Dependency Injection (Provide, Inject Pattern)

`provide`/`inject` — это встроенный в Vue механизм внедрения зависимостей: предок объявляет значение под ключом, любой потомок находит его без промежуточных props. Заметка про паттерн и его границы; базовый API разобран в [[Provide & Inject]].

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `InjectionKey<T>` типизирует ключ, `app.provide()` доступен с Vue 3.0.

## props или provide/inject

| Критерий | props / emits | provide / inject |
|---|---|---|
| Явность зависимости | видна в сигнатуре компонента | скрыта в цепочке предков |
| Глубина передачи | 1–2 уровня | любая, дерево нестабильно |
| Кто потребитель | конкретный ребёнок | любой потомок, включая слоты |
| Рефакторинг | компилятор находит все использования | ключ ищется по импорту |
| Типизация | полная | полная при `InjectionKey` |
| Тестирование | props в `mount` | `global.provide` или провайдер-обёртка |
| Риск | prop drilling | «сервис-локатор» и неявные связи |

Правило: props — пока путь короткий и зависимость локальная. `provide` — когда через дерево идёт тема, i18n, сессия, API-клиент или контекст составного виджета.

## Типизированные ключи

```ts
// features/checkout/model/context.ts
import { inject, type ComputedRef, type InjectionKey } from 'vue'

export interface CheckoutContext {
  step: ComputedRef<number>
  next: () => void
  back: () => void
}

export const CheckoutKey: InjectionKey<CheckoutContext> = Symbol('checkout')

export function useCheckout(): CheckoutContext {
  const context = inject(CheckoutKey)
  if (!context) {
    throw new Error('useCheckout() доступен только внутри <CheckoutProvider>')
  }
  return context
}
```

`Symbol` исключает случайное совпадение ключей из разных библиотек. `InjectionKey<T>` синхронизирует типы: провайдер и потребитель не разойдутся. Строковый ключ допустим в прототипе, но в приложении почти всегда ошибка.

## Провайдер

```vue
<!-- features/checkout/ui/CheckoutProvider.vue -->
<script setup lang="ts">
import { computed, provide, ref } from 'vue'
import { CheckoutKey } from '../model/context'

const step = ref(0)

provide(CheckoutKey, {
  step: computed(() => step.value),
  next: () => {
    step.value += 1
  },
  back: () => {
    step.value = Math.max(0, step.value - 1)
  },
})
</script>

<template>
  <section class="checkout">
    <slot />
  </section>
</template>
```

Состояние живёт в провайдере, наружу отдаётся `computed` и команды. Потребитель не может присвоить `step.value = 99` — инвариант перехода шагов остаётся в одном месте.

## Потребитель

```vue
<!-- features/checkout/ui/CheckoutStep.vue -->
<script setup lang="ts">
import { useCheckout } from '../model/context'

const { step, next, back } = useCheckout()
</script>

<template>
  <div>
    <p>Шаг {{ step + 1 }}</p>
    <button type="button" @click="back">Назад</button>
    <button type="button" @click="next">Далее</button>
  </div>
</template>
```

Обёртка `useCheckout()` даёт три вещи: тип, понятную ошибку при использовании вне провайдера и единую точку для будущих изменений контракта.

## Реактивность

- `provide(key, ref(...))` — потребитель видит изменения; `provide(key, value)` — только снимок.
- `provide(key, reactive({...}))` — работает, но деструктуризация в потребителе теряет реактивность.
- `provide(key, computed(...))` — лучший вариант для чтения.
- `readonly()` защищает состояние, но не заменяет команды: мутации должны идти через функции провайдера.
- Объект контекста собирайте один раз в `setup`, а не пересоздавайте на каждый рендер.

## Значения по умолчанию

```ts
import { inject } from 'vue'
import { ThemeKey, createTheme, type Theme } from './theme'

// фабрика вызывается только если провайдера нет
const theme = inject<Theme>(ThemeKey, () => createTheme('light'), true)
```

Второй аргумент `inject` используется, только если провайдера нет. Если провайдер передал `undefined`, Vue тоже возьмёт default — поэтому не предоставляйте `undefined` как «пустое значение», используйте `null` и явный тип. В библиотечном композабле, который могут вызвать вне `setup`, сначала проверяйте `hasInjectionContext()`.

## app-level provide

```ts
// app/providers/api.ts
import type { App } from 'vue'
import { ApiKey } from '@/shared/api/context'
import { createApiClient } from '@/shared/api/client'

export function installApi(app: App) {
  app.provide(ApiKey, createApiClient({
    baseUrl: import.meta.env.VITE_API_URL,
    getToken: () => localStorage.getItem('token'),
  }))
}
```

`app.provide` доступен всем компонентам приложения и удобен для сервисов без реактивного состояния: API-клиент, логгер, конфиг. Для состояния предпочтителен Pinia — она даёт devtools, SSR-сериализацию и предсказуемые подписки.

## Тестирование

```ts
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { expect, test } from 'vitest'
import CheckoutStep from './CheckoutStep.vue'
import { CheckoutKey } from '../model/context'

test('показывает шаг из контекста', () => {
  const step = ref(2)
  const wrapper = mount(CheckoutStep, {
    global: {
      provide: {
        [CheckoutKey as symbol]: {
          step: computed(() => step.value),
          next: () => { step.value += 1 },
          back: () => { step.value -= 1 },
        },
      },
    },
  })

  expect(wrapper.text()).toContain('Шаг 3')
})
```

Если тестируется сам провайдер, монтируйте его без подмены и проверяйте дочерний компонент: так проверяется реальная цепочка и реактивность.

## Антипаттерн «сервис-локатор»

```ts
// ❌ компонент сам достаёт всё, что ему нужно, из глобального контейнера
const api = inject(ApiKey)!
const auth = inject(AuthKey)!
```

Такой компонент нельзя понять по сигнатуре, сложно тестировать и легко сломать при переносе в другое место. Зависимости становятся невидимыми.

```ts
// ✅ локальные данные — через props, сквозные сервисы — через один контекст
const props = defineProps<{ orderId: string }>()
const checkout = useCheckout()
```

Сквозные зависимости, которые действительно общие для всего приложения: тема, локаль, текущая сессия, API-клиент, аналитика. Всё, что относится к сценарию, передавайте явно.

Схема: выбор способа передачи зависимости.

```mermaid
flowchart TD
  Q{"Сколько уровней до потребителя?"} -->|"1–2"| P["props и emits"]
  Q -->|"много, дерево меняется"| C{"Зависимость общая для приложения?"}
  C -->|"да"| A["app.provide или Pinia"]
  C -->|"нет, контекст фичи"| I["provide/inject с InjectionKey"]
  I --> W["Обёртка useX() с проверкой"]
  A --> W
```

## Связанное

- [[Provide & Inject]]
- [[Local State vs Provide, Inject vs Global]]
- [[Compound Components (Vue)]]
- [[Plugin Architecture (Vue)]]
- [[Component Testing]]
