---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vue Test Utils (VTU)

`@vue/test-utils` — официальная библиотека для монтирования Vue-компонентов в тестах. Создаёт настоящее приложение Vue, возвращает `wrapper` с методами поиска, событий и ассершенов и позволяет подменять детей, плагины и глобальные свойства.

> [!info] Актуально на декабрь 2026: `@vue/test-utils` 2.6.0, Vue 3.5.47. VTU 2 работает только с Vue 3; для Vue 2 остаётся ветка 1.x.

Схема: тест на VTU — от монтирования и глобальных опций до ассершенов и размонтирования.

```mermaid
flowchart TD
  Mount["mount или shallowMount"] --> Global["global: plugins, provide, stubs"]
  Global --> Wrapper["wrapper: find, get, findAll, findComponent"]
  Wrapper --> Action["trigger, setValue, setProps"]
  Action --> Tick["nextTick или flushPromises"]
  Tick --> Assert["Ассершены: text, attributes, emitted"]
  Assert --> Unmount["unmount, если был attachTo"]
```

## mount и shallowMount

```ts
import { mount, shallowMount } from '@vue/test-utils'
import UserCard from './UserCard.vue'

// Полный рендер: дочерние компоненты монтируются по-настоящему
const full = mount(UserCard, { props: { name: 'Аня' } })

// Только тестируемый компонент: дети заменяются на <child-stub>
const shallow = shallowMount(UserCard, { props: { name: 'Аня' } })
```

`shallowMount` — алиас `mount(Component, { shallow: true })`. Опции `mount`: `props`, `attrs`, `slots`, `global` (`plugins`, `mocks`, `provide`, `components`, `stubs`), `attachTo`, `shallow` и `data` (только Options API). `data` для `<script setup>` не работает — начальное состояние задаётся через пропсы или моки.

## Props и setProps

Пропсы передаются как есть и **не оборачиваются в реактивность**: `wrapper.vm.items` — тот же массив, что передали. Мутация такого объекта на месте ререндер не вызовет.

```ts
const wrapper = mount(Counter, { props: { start: 3 } })
expect(wrapper.get('output').text()).toBe('3')

await wrapper.setProps({ start: 10 }) // возвращает Promise, ждёт обновления
expect(wrapper.get('output').text()).toBe('10')
```

Если тест опирается на мутацию объекта, передавайте `reactive(['a'])` и ждите `nextTick()`.

## События: trigger и emitted

```ts
const wrapper = mount(SearchBox)

await wrapper.get('input').trigger('keydown.enter')
await wrapper.get('button').trigger('click', { button: 0 })

expect(wrapper.emitted('search')).toHaveLength(1)
expect(wrapper.emitted('search')?.[0]).toEqual(['vue'])
```

`trigger` возвращает `nextTick()`, поэтому `await` гарантирует обновление DOM. Модификаторы клавиш работают в имени события (`keydown.enter`). Второй аргумент — свойства `Event` (`key`, `clientX`), а не значение поля.

## Формы: setValue

```ts
await wrapper.get('input[type="text"]').setValue('Привет')
await wrapper.get('input[type="checkbox"]').setValue(true)
await wrapper.get('select').setValue('option-2')
```

`setValue` разбирается в типе элемента: checkbox/radio выставляют `checked`, `<select>` — `selected` (включая `multiple`), `contenteditable` получает `innerHTML` и только `input`. Для текстового поля это ввод + `input`, чего достаточно для `v-model`.

## Поиск элементов

| Метод | Возвращает | Если не найдено |
|---|---|---|
| `find(selector)` | `DOMWrapper` | пустой wrapper, `exists() === false` |
| `get(selector)` | `DOMWrapper` | бросает ошибку |
| `findAll(selector)` | массив врапперов | пустой массив |
| `findComponent(Comp)` | `VueWrapper` | пустой wrapper |
| `getComponent(Comp)` | `VueWrapper` | бросает ошибку |

`find` принимает CSS-селектор или компонент. Для тестов стабильнее `data-testid`, чем классы: `wrapper.find('[data-testid="cart-row"]')`.

## wrapper.vm и defineExpose

В `<script setup>` всё закрыто по умолчанию: снаружи видно только отданное через `defineExpose`. «Дёргать внутренние методы» не получится — и это правильно.

```ts
// ❌ Внутренностей нет в контракте
expect(wrapper.vm.internalTimer).toBeUndefined()

// ✅ Проверка через DOM и события
await wrapper.get('[data-testid="pause"]').trigger('click')
expect(wrapper.emitted('paused')).toHaveLength(1)
```

Если компонент даёт императивный API (`focus()`, `scrollTo()`), тестируйте именно его:

```ts
const wrapper = mount(SearchInput, { attachTo: document.body })
const input = wrapper.get('input').element as HTMLInputElement

;(wrapper.vm as unknown as { focus: () => void }).focus()
expect(document.activeElement).toBe(input)
```

## Стабы дочерних компонентов

```ts
import { h } from 'vue'
import { RouterLinkStub } from '@vue/test-utils'

const wrapper = mount(Checkout, {
  global: {
    stubs: {
      PaymentForm: true, // <payment-form-stub />
      HeavyChart: { render: () => h('div', { class: 'chart-stub' }) },
      RouterLink: RouterLinkStub, // стаб с props('to')
    },
    renderStubDefaultSlot: true,
  },
})

expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/cart')
```

По умолчанию заглушка **не рендерит** содержимое слота — включайте `renderStubDefaultSlot`, если проверяете слот. `stubs: ['Child']` короче, но не даёт кастомизировать разметку.

## global: plugins, mocks, provide

```ts
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/', component: { render: () => null } }],
})

const wrapper = mount(AppHeader, {
  global: {
    plugins: [createPinia(), router],
    provide: { apiBase: '/api' }, // аналог app.provide
    mocks: { $t: (key: string) => key }, // свойства плагинов: this.$t
  },
})
```

`global.mocks` подменяет только то, что ставят плагины (`$t`, `$store`, `$router`), и не трогает нативные `$root`, `$children`. Общие настройки на весь прогон — через `config.global` в setup-файле.

## attachTo и реальный DOM

```ts
const wrapper = mount(Modal, { attachTo: document.body, props: { open: true } })

expect(document.body.querySelector('.modal')).not.toBeNull()
wrapper.unmount() // обязательно: иначе узлы останутся в body между тестами
```

Без `attachTo` компонент живёт в отвязанном `div`, и ломается всё, что зависит от документа: фокус, `document.activeElement`, клики вне элемента, `IntersectionObserver`, `Teleport` в `body`.

## Асинхронность

```ts
import { flushPromises } from '@vue/test-utils'

await wrapper.get('form').trigger('submit') // один тик
await flushPromises() // все разрешённые промисы и их продолжения
expect(wrapper.get('[role="alert"]').text()).toBe('Сохранено')
```

`await trigger()`/`await setValue()` хватает для синхронной реакции. `flushPromises()` нужен после запросов и `watch` с `flush: 'post'`. С фейковыми таймерами используйте `vi.advanceTimersByTimeAsync`.

## Типизация

```ts
const wrapper = mount(PriceInput, { props: { modelValue: 0 } }) // props проверяются

const input = wrapper.find<HTMLInputElement>('input') // element: HTMLInputElement
expect(input.element.value).toBe('0')

expect(wrapper.emitted<[number]>('update:modelValue')?.[0]).toEqual([12.5])

type PriceInputWrapper = VueWrapper<InstanceType<typeof PriceInput>>
```

## Пример: компонент с событием

```vue
<!-- src/components/PriceInput.vue -->
<script setup lang="ts">
const props = defineProps<{ modelValue: number; currency?: string }>()

const emit = defineEmits<{
  'update:modelValue': [value: number]
  invalid: [reason: string]
}>()

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value.replace(',', '.')
  const parsed = Number.parseFloat(raw)

  if (Number.isNaN(parsed)) {
    emit('invalid', 'not-a-number')
    return
  }
  emit('update:modelValue', parsed)
}
</script>

<template>
  <label class="price-input">
    <span>Цена, {{ props.currency ?? '₽' }}</span>
    <input :value="props.modelValue" inputmode="decimal" @input="onInput" />
  </label>
</template>
```

```ts
// src/components/PriceInput.spec.ts
import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import PriceInput from './PriceInput.vue'

test('эмитит число при вводе с запятой', async () => {
  const wrapper = mount(PriceInput, { props: { modelValue: 0 } })

  await wrapper.get('input').setValue('12,5')
  expect(wrapper.emitted<[number]>('update:modelValue')).toEqual([[12.5]])
})

test('эмитит invalid на нечисло', async () => {
  const wrapper = mount(PriceInput, { props: { modelValue: 0 } })

  await wrapper.get('input').setValue('abc')
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(wrapper.emitted('invalid')).toEqual([['not-a-number']])
})

test('показывает валюту из пропса', () => {
  const wrapper = mount(PriceInput, { props: { modelValue: 0, currency: '$' } })
  expect(wrapper.get('label').text()).toContain('$')
})
```

## Практика

**Упражнение.** Написать спеку на `PriceInput` без обращения к внутренностям — 20–30 минут.

- Шаги:
  1. Смонтировать компонент с `props: { modelValue: 0 }`, ввести `12,5` через `setValue` и проверить `emitted<[number]>('update:modelValue')`.
  2. Добавить кейс «нечисло»: `setValue('abc')` — `update:modelValue` отсутствует, `invalid` равен `[['not-a-number']]`.
  3. Проверить императивный API (`defineExpose`): смонтировать с `attachTo: document.body`, вызвать метод и сверить `document.activeElement`, затем обязательно `unmount()`.
  4. Заменить заглушку ссылки на `RouterLinkStub`, смонтировать родителя с `renderStubDefaultSlot: true` и достать `props('to')`.
- Критерий готовности:
  - [ ] Три теста зелёные; в спеке нет `wrapper.vm` там, где компонент не отдаёт API через `defineExpose`.
  - [ ] Нет `setTimeout` и ручных задержек — только `await trigger`/`setValue` и `flushPromises()`.
  - [ ] Каждый `mount` с `attachTo` завершается `wrapper.unmount()`.

**Вопросы для самопроверки.**

1. **Базовый.** Почему `await wrapper.get('input').setValue('12,5')` хватает для проверки `v-model`, а после ответа API — нет?
   <details><summary>Ответ</summary>

   `setValue` диспатчит `input` и возвращает `nextTick()`, поэтому синхронная реакция `v-model` уже применена. Ответ API разрешается позже и тянет за собой цепочку промисов; до `flushPromises()` DOM ещё не обновлён, и ассершен увидит старое состояние.
   </details>

2. **Средний.** Чем `global.mocks` отличается от `global.provide` и что из этого видит `inject`?
   <details><summary>Ответ</summary>

   `global.mocks` подменяет свойства экземпляра, которые ставят плагины (`$t`, `$router`), — это доступ через `this`. `global.provide` наполняет тот же реестр, что и `app.provide`, поэтому его видят `inject` и композаблы. Мок `$t` через `mocks` не спасёт компонент, который вызывает `inject(I18nKey)`.
   </details>

3. **Сложный.** Почему строковая заглушка слота не получает slot-props и как проверить компонент, который их отдаёт?
   <details><summary>Ответ</summary>

   Строка в `slots` — это текст, а не функция: Vue рендерит его как содержимое по умолчанию и не вызывает с аргументами. Чтобы проверить scoped-слот, нужен компонент-harness в отдельном `.vue`-файле, который объявляет `<template #default="{ item, index }">` и выводит полученные значения в разметку.
   </details>

## Связанное

- [[Component Testing]]
- [[Vue Testing Library]]
- [[Vitest]]
- [[Mocking API (MSW)]]
- [[defineExpose]]
