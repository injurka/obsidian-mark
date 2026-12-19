---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Component Testing

Компонентный тест монтирует настоящий Vue-компонент и проверяет то, что видит пользователь и родитель: отрендеренный DOM, доступные роли, исходящие события. Это основной уровень для Vue-приложений — между чистым юнитом и сквозным E2E.

> [!info] Актуально на декабрь 2026: Vue 3.5.47, `@vue/test-utils` 2.6.0, `@testing-library/vue` 8.1.0, Vitest 5.1.2. `<Suspense>` в 3.5 по-прежнему экспериментален — тесты с ним держите отдельно от стабильного набора.

## Что считать компонентным тестом

| Признак | Компонентный тест | Не компонентный |
|---|---|---|
| Что монтируется | один компонент, иногда с реальными детьми | приложение целиком → E2E |
| Что проверяется | DOM, роли, текст, `emitted`, вызовы API | внутренние рефы, приватные функции |
| Зависимости | сеть и тяжёлые дети подменены | всё настоящее → integration/E2E |
| Скорость | десятки миллисекунд | секунды и минуты |

Граница простая: если в тесте вызывается `mount` и есть ассершен по отрендеренному результату — это компонентный тест, даже когда внутри работают настоящие router и pinia.

## Изоляция против интеграции

Полная изоляция (все дети — заглушки, все зависимости — моки) даёт зелёные тесты, которые не ловят сломанную связку. Полная интеграция превращает компонентный тест в медленный E2E. Рабочее правило: **подменяйте границу, а не соседей**.

Схема: изоляция против интеграции — рабочая точка там, где подменена граница, а не соседи.

```mermaid
flowchart TD
  Start["Компонент под тестом"] --> Choice{"Что подменяем?"}
  Choice -->|"всё: детей и зависимости"| Iso["Полная изоляция"]
  Choice -->|"границу: сеть и тяжёлых детей"| Mid["Рабочая середина"]
  Choice -->|"ничего"| Full["Полная интеграция"]
  Iso --> IsoBad["Связки не проверены — баг проходит мимо"]
  Full --> FullBad["Медленно и хрупко — второй E2E"]
  Mid --> Good["Контракт и связки проверены за десятки мс"]
```

```ts
// ✅ Реальный ребёнок: проверяем, что данные дошли до него
const wrapper = mount(ProductCard, { props: { id: 7, title: 'Клавиатура', price: 4990, inStock: true } })
expect(wrapper.getComponent(PriceTag).props('amount')).toBe(4990)

// ✅ Тяжёлый ребёнок заглушён: его внутренности проверяются своими тестами
const heavy = mount(Dashboard, { global: { stubs: { RevenueChart: true } } })
expect(heavy.find('revenue-chart-stub').exists()).toBe(true)
```

Сеть подменяйте через [[Mocking API (MSW)]], а не моком модуля `api.ts`; router и pinia берите настоящие; простые дочерние компоненты оставляйте живыми — их связка и есть предмет проверки.

## Мок дочерних компонентов

```ts
import { h } from 'vue'

const wrapper = mount(Checkout, {
  global: {
    stubs: {
      AddressForm: true, // <address-form-stub />
      PaymentWidget: { render: () => h('div', { class: 'payment-stub' }) },
      Transition: false, // отключить стаб встроенного компонента
    },
  },
})
```

- заглушка по умолчанию **не рендерит** слот — включите `renderStubDefaultSlot: true`;
- `shallowMount` стабит всех детей сразу, и тогда не проверить ни одной связки;
- `defineAsyncComponent` в стабе превращается в обычную заглушку — простой способ убрать `Suspense` из теста.

## Слоты

```ts
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'

const wrapper = mount(ProductCard, {
  props: { id: 1, title: 'Кружка', price: 500, inStock: true },
  slots: {
    default: 'Подпись под карточкой',
    badge: h('em', { class: 'hit' }, 'Хит'),
  },
})

expect(wrapper.get('.card').text()).toContain('Подпись под карточкой')
expect(wrapper.get('.hit').text()).toBe('Хит')
```

Vue Test Utils компилирует строку в `slots` как шаблон. При `badge: '<em>Хит</em>'` появится элемент `em`. Проверьте его через `expect(wrapper.get('em').text()).toBe('Хит')`. В строковом шаблоне scoped-слота доступны `params`, например `'{{ params.price }}'`. Для сложной логики удобно передать функцию или компонент. [Примеры VTU](https://test-utils.vuejs.org/guide/advanced/slots.html).

## provide/inject

```ts
const wrapper = mount(ThemeToggle, {
  global: { provide: { theme: { value: 'dark' } } },
})
expect(wrapper.get('button').attributes('data-theme')).toBe('dark')
```

Если тестируется сам провайдер, монтируйте его без подмены и проверяйте детей: так проверяется реальная цепочка `provide` → `inject`, включая реактивность и `readonly`.

## Router и Pinia

```ts
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useCartStore } from '@/stores/cart'
import CartButton from './CartButton.vue'

test('показывает количество товаров из стора', async () => {
  const pinia = createPinia()
  setActivePinia(pinia) // стор доступен и вне компонента

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/cart', name: 'cart', component: { render: () => null } }],
  })

  const wrapper = mount(CartButton, { global: { plugins: [pinia, router] } })

  useCartStore().add({ id: 1, title: 'Кружка', price: 500 })
  await nextTick()

  expect(wrapper.get('button').text()).toContain('1')
})
```

`createMemoryHistory()` не трогает `window.history`. Если компонент рендерит `<RouterView>`, дождитесь `await router.isReady()`. Навигацию проверяйте через `await router.push('/cart')`, а не моком `$router`. Шпионы на actions — `createTestingPinia` из `@pinia/testing`, см. [[Testing Pinia Stores]].

## Асинхронность

```ts
import { flushPromises } from '@vue/test-utils'

const wrapper = mount(UserList)
await flushPromises() // запрос + обновление DOM
expect(wrapper.findAll('[data-testid="user-row"]')).toHaveLength(3)
```

Порядок: `await trigger()` — один тик; `flushPromises()` — все разрешённые промисы; `vi.waitFor()` — если обновление приходит по таймеру или из нескольких источников. `<Suspense>` (экспериментально в 3.5) требует двух проходов:

```ts
import { Suspense, h } from 'vue'

const wrapper = mount(() => h(Suspense, null, { default: () => h(AsyncProfile) }))
await flushPromises()
expect(wrapper.get('[data-testid="profile-name"]').text()).toBe('Аня')
```

Если компонент можно проверить без `Suspense`, проверяйте без него.

## Снапшоты: за и против

| За | Против |
|---|---|
| Быстро фиксируют неожиданные изменения разметки | Диффы на сотни строк никто не читает |
| Удобны для маленьких презентационных компонентов | Ломаются от любого безопасного рефакторинга |
| `toMatchInlineSnapshot` держит ожидание рядом | Обновляют «на автомате» (`-u`), не глядя |
| Дополняют визуальные тесты | Не проверяют поведение и доступность |

Снапшот допустим для небольших «глупых» компонентов и иконок, но не как единственный тест. Для презентационных состояний надёжнее сторис + Chromatic — см. [[Visual & A11y Testing (Storybook)]].

## Пример

```vue
<!-- src/components/ProductCard.vue -->
<script setup lang="ts">
import PriceTag from './PriceTag.vue'

const props = defineProps<{
  id: number
  title: string
  price: number
  inStock: boolean
}>()

const emit = defineEmits<{ add: [id: number] }>()
</script>

<template>
  <article class="card" :data-testid="`product-${props.id}`">
    <h3>{{ props.title }}</h3>
    <PriceTag :amount="props.price" />
    <slot name="badge" :in-stock="props.inStock" />
    <button :disabled="!props.inStock" @click="emit('add', props.id)">
      {{ props.inStock ? 'В корзину' : 'Нет в наличии' }}
    </button>
  </article>
</template>
```

```ts
// src/components/ProductCard.spec.ts
import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import ProductCard from './ProductCard.vue'
import PriceTag from './PriceTag.vue'

const baseProps = { id: 7, title: 'Клавиатура', price: 4990, inStock: true }

test('эмитит add с id при клике', async () => {
  const wrapper = mount(ProductCard, { props: baseProps })
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('add')).toEqual([[7]])
})

test('блокирует кнопку, если товара нет', () => {
  const wrapper = mount(ProductCard, { props: { ...baseProps, inStock: false } })
  expect(wrapper.get('button').attributes('disabled')).toBeDefined()
})

test('отдаёт цену в дочерний PriceTag', () => {
  const wrapper = mount(ProductCard, { props: baseProps })
  expect(wrapper.getComponent(PriceTag).props('amount')).toBe(4990)
})

test('выводит слот badge', () => {
  const wrapper = mount(ProductCard, { props: baseProps, slots: { badge: 'Хит продаж' } })
  expect(wrapper.get('.card').text()).toContain('Хит продаж')
})
```

## Практика

**Упражнение.** Переписать снапшот-тест на поведенческий и добавить интеграционный с настоящей Pinia — 30–40 минут.

- Шаги:
  1. Найти спеку с `toMatchSnapshot`, записать размер файла снапшота и удалить сам снапшот.
  2. Заменить `vi.mock('./api')` на MSW-хендлер: успешный ответ и `500`; во втором случае проверить `role="alert"` после `flushPromises()`.
  3. Добавить тест с `createPinia()`, `setActivePinia()`, `createMemoryHistory()` и `await router.isReady()`: нажать кнопку, дождаться `nextTick()`, проверить счётчик в тексте.
  4. Оставить `PriceTag` живым, заглушить только `RevenueChart` (`stubs: { RevenueChart: true }`) и проверить `props('amount')` через `getComponent(PriceTag)`.
- Критерий готовности:
  - [ ] В папке нет `__snapshots__`; каждый тест укладывается в 100 мс.
  - [ ] Тест падает, если переименовать контракт (например, emit `add` → `select`).
  - [ ] Сеть подменена только MSW: ни одного `vi.mock` модуля `api`.

**Вопросы для самопроверки.**

1. **Базовый.** Что проверяет компонентный тест, чего не проверяет юнит-тест функции?
   <details><summary>Ответ</summary>

   Связку «состояние → разметка → событие»: что компонент отрендерил нужные роли и текст, отдал событие с правильным аргументом и отреагировал на пропсы. Чистая функция проверяется изолированно, а здесь в игре шаблон, реактивность и контракт с родителем.
   </details>

2. **Средний.** Зачем `createMemoryHistory` и `await router.isReady()`?
   <details><summary>Ответ</summary>

   `createMemoryHistory` не трогает `window.history` и не зависит от окружения jsdom, поэтому тесты не протекают друг в друга. `router.isReady()` дожидается первого разрешения маршрута: без него `<RouterView>` при монтировании отрендерит пустоту, и ассершен по странице упадёт.
   </details>

3. **Сложный.** Когда снапшот оправдан, а когда превращается в зелёный шум?
   <details><summary>Ответ</summary>

   Оправдан для маленького презентационного компонента или иконки, где разметка и есть контракт, и дифф реально читают. Шум — когда снапшот на сотни строк обновляют через `-u` не глядя: он ломается от безопасного рефакторинга и при этом не проверяет ни поведение, ни доступность.
   </details>

## Связанное

- [[Vue Test Utils (VTU)]]
- [[Vue Testing Library]]
- [[Testing Strategy]]
- [[Testing Pinia Stores]]
- [[Slots & Scoped Slots]]
