---
type: practice
tags: [vue/practice, vue/core/components]
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lab 02 — Component API: типизированный `QuantityStepper`

> [!info] Актуально на декабрь 2026: Vue 3.5.47. `defineModel` стабилен с 3.4; реактивная деструктуризация props и `useTemplateRef` — с 3.5.

Компонент — это контракт: что входит через props, что выходит через emits, что можно подставить слотом и что разрешено вызывать снаружи. Лаборатория собирает такой контракт целиком и проверяет его типами, тестами и клавиатурой.

## Цель

Сделать степпер количества с полным публичным API — типизированные props с дефолтами, `v-model`, два события, scoped-слот, `defineExpose` — и довести до состояния «`vue-tsc` чист, тесты зелёные, скринридер понимает».

## Контекст

Корзина: счётчик 0…N с шагом, блокировкой и подсказкой «до 10 шт.». Требования дизайн-системы: нативные кнопки, видимый фокус, объявление значения, внешний вызов `focus()` при открытии панели.

Схема: контракт компонента — куда уходит значение и что открыто наружу.

```mermaid
flowchart LR
  P["v-model у родителя"] --> M["defineModel"]
  M --> E["emit update:modelValue"]
  M --> X["defineExpose: focus"]
```

## Шаги

### 1. Контракт входа: props с дефолтами

```ts
interface Props { min?: number; max?: number; step?: number; label?: string; disabled?: boolean }
const { min = 0, max = 99, step = 1, label = 'Количество', disabled = false } = defineProps<Props>()
```

### 2. v-model, события, слот, внешний API

```ts
const value = defineModel<number>({ required: true })
const emit = defineEmits<{
  change: [value: number]
  limit: [side: 'min' | 'max']
}>()
defineSlots<{
  hint?: (props: { value: number; min: number; max: number }) => unknown
}>()
const incRef = useTemplateRef<HTMLButtonElement>('inc')
defineExpose({ focus: () => incRef.value?.focus(), stepBy: (delta: number) => move(delta * step) })
```

`defineModel` — сахар над `props.modelValue` + `emit('update:modelValue')`, `required` требует передать проп модели и даёт предупреждение в dev при его отсутствии. `defineSlots` типизирует имя слота и его props. `defineExpose` открывает наружу `focus()` и `stepBy()`, внутренние `value` и `incRef` остаются закрытыми.

### 3. Границы и шаблон

```ts
const canDec = computed(() => !disabled && value.value > min)
const canInc = computed(() => !disabled && value.value < max)

function move(delta: number) {
  const next = Math.min(max, Math.max(min, value.value + delta))
  if (next === value.value) return emit('limit', delta > 0 ? 'max' : 'min')
  value.value = next
  emit('change', next)
}
```

```vue
<template>
  <div class="stepper" role="group" :aria-label="label">
    <button ref="dec" type="button" data-testid="dec" :disabled="!canDec" :aria-label="`Уменьшить: ${label}`" @click="move(-step)">−</button>
    <output data-testid="value">{{ value }}</output>
    <button ref="inc" type="button" data-testid="inc" :disabled="!canInc" :aria-label="`Увеличить: ${label}`" @click="move(step)">+</button>
    <slot name="hint" :value="value" :min="min" :max="max" />
  </div>
</template>
```

`<output>` — не украшение: у него неявная роль `status` и live-регион, поэтому новое значение читается скринридером без ручного `aria-live`. Нативные `<button>` дают Enter/Space и фокус бесплатно, `disabled` убирает кнопку из Tab-порядка, `aria-label` на группе объясняет, что это счётчик. Границы держите в `move`, а не в родителе — иначе валидация размажется по трём местам.

### 4. Тесты контракта

```ts
import { mount } from '@vue/test-utils'
import QuantityStepper from './QuantityStepper.vue'

it('эмитит значение, упирается в max и отдаёт focus', async () => {
  const wrapper = mount(QuantityStepper, { props: { modelValue: 1, max: 2 }, attachTo: document.body })
  const vm = wrapper.vm as unknown as { focus: () => void; stepBy: (d: number) => void }

  vm.focus()
  expect(document.activeElement).toBe(wrapper.get('[data-testid="inc"]').element)
  await wrapper.get('[data-testid="inc"]').trigger('click')
  expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([2])
  vm.stepBy(1)
  expect(wrapper.emitted('update:modelValue')).toHaveLength(1)
  expect(wrapper.emitted('limit')?.[0]).toEqual(['max'])
})
```

### 5. Типы и типичные ошибки

`defineModel()` без generic даёт `any`, и `v-model` начинает пропускать строки; `defineProps<Props>()` без дефолтов делает `min` возможно `undefined` — деструктуризация с `= 0` это лечит.

## Критерии приёмки

- [ ] Ни одного `any` в публичном API; `vue-tsc --noEmit` чист, тесты зелёные.
- [ ] `v-model` работает в обе стороны, `defineModel` с generic и `required`.
- [ ] `limit` приходит на границе, `change` — только при реальном изменении.
- [ ] Scoped-слот типизирован; наружу открыты только `focus()` и `stepBy()`.
- [ ] a11y: `role="group"` + имя, кнопки с `aria-label`, `<output>` как live-регион, видимый фокус; Tab/Enter/Space работают.

## Как проверить

```bash
bunx vue-tsc --noEmit && bunx vitest run
bun run dev
```

Tab до «−», Enter — значение падает; Space на «+» — растёт. На `max` кнопка `disabled` и не фокусируется. Включите скринридер (NVDA/VoiceOver): при изменении читается новое число. В axe DevTools у группы и кнопок не должно быть пустых имён. Смонтируйте компонент без `v-model` — TypeScript обязан ругнуться на `modelValue`.

## Вопросы

<details><summary>1. Что `defineModel` делает под капотом?</summary>

Объявляет prop `modelValue` и emit `update:modelValue`, а возвращает ref: запись в него эмитит событие. Ручная версия требует продублировать тип prop, тип emit и обновление в каждом обработчике. Модификаторы (`v-model.trim`) нужно объявлять и обрабатывать самому.
</details>

<details><summary>2. Почему в 3.4 нельзя было деструктурировать props, а в 3.5 можно?</summary>

До 3.5 деструктуризация компилировалась в чтение значения один раз — props переставали обновляться. В 3.5 компилятор превращает обращения к деструктурированным именам в `props.имя`, поэтому реактивность сохраняется, а дефолты пишутся обычным JS.
</details>

<details><summary>3. Куда попадают атрибуты, не объявленные в props?</summary>

В `$attrs` и автоматически на корневой элемент (fallthrough). Если корней несколько или нужен контроль — `defineOptions({ inheritAttrs: false })` и `v-bind="$attrs"` вручную. `class` и `style` мержатся, обработчики событий складываются.
</details>

<details><summary>4. Зачем `defineExpose`, если `<script setup>` и так закрыт?</summary>

Именно поэтому: без `defineExpose` родитель через `ref` не увидит ничего. Это единственный способ дать узкий императивный API (`focus()`, `scrollTo()`), не открывая всё состояние компонента.
</details>

<details><summary>5. Почему `wrapper.vm` не видит внутренние refs и как тестировать слот?</summary>

`<script setup>` закрывает инстанс; наружу доступно только то, что в `defineExpose`. Слот тестируется через `slots` в опциях `mount`, включая scoped-вариант с функцией: проверяйте отрендеренный текст, а не внутренние переменные.
</details>

## Связанное

- [[Component v-model]] — `defineModel`, модификаторы, несколько моделей.
- [[Component Events & Emits]] — типизация emits.
- [[Slots & Scoped Slots]] — слоты и их типы.
- [[Component Refs & defineExpose]] — императивный API.
- [[Vue Test Utils (VTU)]] — `mount`, `emitted`, `attachTo`.
