---
type: note
tags:
  - vue/state
  - vue/state/pinia
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Тестирование сторов Pinia

Стор невозможно создать без инстанса Pinia, его действия содержат основную логику, а плагины меняют поведение — тест должен закрыть все три пункта. Для юнит-тестов стора хватает `createPinia()` + `setActivePinia()`, для компонентов — `createTestingPinia()` из `@pinia/testing`.

> [!info] Актуально на декабрь 2026: `@pinia/testing` 2.0.2, pinia 4.1.0, vitest 5.1.2, `@vue/test-utils` 2.6.0.

Схема: два пути тестирования — юнит-тест логики стора и тест компонента через `createTestingPinia` со стабами действий.

```mermaid
flowchart TD
  T["тест"] --> Q{"что проверяем"}
  Q -->|"логику стора"| U["createPinia и setActivePinia в beforeEach"]
  U --> S1["useStore() без аргумента берёт активный инстанс"]
  Q -->|"компонент со стором"| M["createTestingPinia в global.plugins"]
  M --> O["initialState по $id, stubActions, createSpy"]
  O --> S2["mount, стор берётся из testing pinia"]
  S2 --> A2["действия — спаи, состояние не меняется"]
  S1 --> A1["assert state, getters, вызовы API"]
  A1 --> R["новый pinia на каждый тест"]
  A2 --> R
  R --> W["stubActions ловит только вызовы через инстанс"]
```

## Юнит-тест стора

```ts
// stores/counter.spec.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useCounterStore } from './counter'

describe('counter store', () => {
  beforeEach(() => {
    // свежий pinia на каждый тест + регистрация как активного
    setActivePinia(createPinia())
  })

  it('стартует с нуля', () => {
    const counter = useCounterStore()
    expect(counter.count).toBe(0)
  })

  it('инкрементирует на переданное значение', () => {
    const counter = useCounterStore()
    counter.increment(10)
    expect(counter.count).toBe(10)
  })
})
```

`setActivePinia` нужен, чтобы `useCounterStore()` без аргумента подхватил инстанс. Альтернатива — передавать инстанс явно: `useCounterStore(pinia)`.

> [!warning] `setActivePinia` — глобальное состояние модуля. При параллельных тестах в одном файле (`it.concurrent`) используйте явную передачу `useCounterStore(pinia)` или отдельный `pinia` в каждом тесте.

### Плагины в юнит-тестах

Плагины не применяются, пока Pinia не установлена в приложение. Достаточно пустого приложения, созданного один раз:

```ts
import { createApp } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { persistPlugin } from '@/stores/plugins/persist'

const app = createApp({})

beforeEach(() => {
  const pinia = createPinia().use(persistPlugin)
  app.use(pinia) // без этого плагин не выполнится
  setActivePinia(pinia)
})
```

## `createTestingPinia`

Для тестов компонентов: возвращает Pinia, в которой все действия заменены спаями, а состояние можно задать заранее.

```ts
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import Counter from '@/components/Counter.vue'
import { useCounterStore } from '@/stores/counter'

const wrapper = mount(Counter, {
  global: {
    plugins: [createTestingPinia()],
  },
})

const store = useCounterStore() // уже из testing pinia
store.count = 5 // состояние можно править напрямую
store.increment() // действие-стаб: код не выполняется
expect(store.increment).toHaveBeenCalledTimes(1)
```

| Опция | Назначение |
|---|---|
| `initialState` | начальное состояние сторов по их `$id` |
| `stubActions` | `true` (по умолчанию) — все действия-стабы; `false` — реальные; массив имён — выборочно |
| `createSpy` | функция-спай (`vi.fn`), нужна без `globals: true` |
| `plugins` | плагины Pinia, которые должны работать в тесте |

```ts
createTestingPinia({
  initialState: {
    counter: { count: 20 }, // по $id стора
    cart: { items: [{ id: '1', title: 'Книга', price: 500, qty: 2 }] },
  },
  stubActions: false,
  createSpy: vi.fn,
})
```

`initialState` **патчит** стор при создании, а не заменяет: не указанные ключи берутся из `state()`/`ref`.

## Getters и actions

```ts
// stores/cart.ts
export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>([])
  const total = computed(() => items.value.reduce((s, i) => s + i.price * i.qty, 0))

  async function addFromCatalog(id: string) {
    const product = await api.getProduct(id)
    items.value.push({ ...product, qty: 1 })
  }

  return { items, total, addFromCatalog }
})
```

```ts
// stores/cart.spec.ts
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as api from '@/api'
import { useCartStore } from './cart'

vi.mock('@/api') // все экспорты модуля становятся моками

describe('cart store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('считает сумму getter-ом', () => {
    const cart = useCartStore()
    cart.items = [
      { id: '1', title: 'A', price: 100, qty: 2 },
      { id: '2', title: 'B', price: 50, qty: 1 },
    ]
    expect(cart.total).toBe(250) // computed пересчитался автоматически
  })

  it('добавляет товар из каталога', async () => {
    vi.mocked(api.getProduct).mockResolvedValue({
      id: 'p1', title: 'Книга', price: 500,
    })

    const cart = useCartStore()
    await cart.addFromCatalog('p1')

    expect(api.getProduct).toHaveBeenCalledWith('p1')
    expect(cart.items).toHaveLength(1)
    expect(cart.total).toBe(500)
  })

  it('не меняет состояние при ошибке API', async () => {
    vi.mocked(api.getProduct).mockRejectedValue(new Error('500'))
    const cart = useCartStore()

    await expect(cart.addFromCatalog('p1')).rejects.toThrow('500')
    expect(cart.items).toEqual([])
  })
})
```

Если действие не возвращает промис, а запускает цепочку внутри, дождитесь её через `flushPromises()` из `@vue/test-utils`.

## Тест компонента со стором

```ts
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { vi } from 'vitest'
import CheckoutButton from '@/components/CheckoutButton.vue'
import { useCartStore } from '@/stores/cart'

it('блокирует кнопку при пустой корзине', () => {
  const wrapper = mount(CheckoutButton, {
    global: { plugins: [createTestingPinia({ initialState: { cart: { items: [] } }, createSpy: vi.fn })] },
  })

  expect(wrapper.get('button').attributes('disabled')).toBeDefined()
})

it('вызывает checkout по клику', async () => {
  const wrapper = mount(CheckoutButton, {
    global: {
      plugins: [
        createTestingPinia({
          initialState: { cart: { items: [{ id: '1', title: 'A', price: 100, qty: 1 }] } },
          createSpy: vi.fn,
        }),
      ],
    },
  })

  await wrapper.get('button').trigger('click')

  const cart = useCartStore()
  expect(cart.checkout).toHaveBeenCalledTimes(1)
  // состояние не изменилось: действие — стаб
  expect(cart.items).toHaveLength(1)
})
```

## Ловушка стабов в setup-сторах

`stubActions` подменяет методы **на инстансе стора**. В setup-сторе действие, вызывающее другое действие по замыканию, идёт мимо инстанса:

```ts
export const useCounterStore = defineStore('counter', () => {
  const count = ref(0)
  function increment() {
    count.value++
  }
  function incrementTwice() {
    increment() // ❌ замкнутая ссылка, стаб не сработает
    increment()
  }
  return { count, increment, incrementTwice }
})
```

```ts
// option store: this указывает на инстанс, стаб срабатывает
actions: {
  incrementTwice() {
    this.increment() // ✅
    this.increment()
  },
}
```

Лечится вызовом через стор (`useCounterStore().increment()`), но обычно проще не стабить это действие и тестировать реальную реализацию.

## Что тестировать, а что нет

| Тестировать | Не тестировать |
|---|---|
| getters с бизнес-правилами | что `ref` реактивен — это гарантия Vue |
| actions: успех, ошибка, отмена | внутренние вызовы `$patch` |
| начальное состояние, `$reset`, интеграция с API | что `storeToRefs` работает |
| SSR-гидрацию (отдельный e2e) | стили и разметку (это VTU/Playwright) |

Для компонентов, где важнее поведение, чем изоляция, можно вообще не стабилировать действия (`stubActions: false`) и мокать только сеть через MSW — [[Mocking API (MSW)]].

## Связанное

- [[Pinia]]
- [[Vitest]]
- [[Vue Test Utils (VTU)]]
- [[Testing Strategy]]
- [[Mocking API (MSW)]]
