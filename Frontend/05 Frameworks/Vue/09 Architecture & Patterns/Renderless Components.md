---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Renderless Components

Renderless-компонент не рендерит собственную разметку: его шаблон — один `<slot>`, который получает состояние и обработчики. Вся вёрстка остаётся у потребителя, а компонент отвечает за поведение: состояние, клавиатуру, фокус, идентификаторы для ARIA.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `defineSlots` для типизации слот-пропсов — с 3.3, `useId()` для SSR-стабильных id — с 3.5. Подход не экспериментальный.

## Идея

Обычный компонент прячет и логику, и разметку. Renderless прячет только логику, а разметку отдаёт через **slot props** — параметры слота. Потребитель сам решает, будет это `<ul>`, `<div>` или таблица.

Схема: компонент владеет состоянием и поведением, потребитель — DOM; связь идёт через slot props и DOM-события.

```mermaid
flowchart LR
  S["Состояние и клавиатурная логика"] --> R["Renderless-компонент"]
  R -->|"slot props: данные и функции"| U["Разметка потребителя"]
  U -->|"DOM-события"| R
  R -->|"emit update"| O["Внешний владелец значения"]
```

## Пример: Listbox

```vue
<!-- shared/ui/Listbox.vue -->
<script setup lang="ts">
import { computed, ref, useId } from 'vue'

interface Option {
  value: string
  label: string
}

const props = defineProps<{
  options: Option[]
  modelValue: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const uid = useId()
const activeIndex = ref(0)

const activeOption = computed(() => props.options[activeIndex.value])

function optionId(index: number) {
  return `${uid}-option-${index}`
}

function select(index: number) {
  const option = props.options[index]
  if (!option) return
  activeIndex.value = index
  emit('update:modelValue', option.value)
}

function move(delta: number) {
  const count = props.options.length
  if (count === 0) return
  activeIndex.value = (activeIndex.value + delta + count) % count
}

function onKeydown(event: KeyboardEvent) {
  const actions: Record<string, () => void> = {
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    Home: () => { activeIndex.value = 0 },
    End: () => { activeIndex.value = props.options.length - 1 },
    Enter: () => select(activeIndex.value),
    ' ': () => select(activeIndex.value),
  }

  const action = actions[event.key]
  if (!action) return

  event.preventDefault()
  action()
}
</script>

<template>
  <slot
    :options="options"
    :active-index="activeIndex"
    :active-option="activeOption"
    :option-id="optionId"
    :select="select"
    :on-keydown="onKeydown"
  />
</template>
```

В шаблоне нет ни одного DOM-элемента — только слот. `useId()` даёт уникальный префикс, одинаковый на сервере и клиенте, поэтому `aria-activedescendant` не ломает гидрацию.

Потребитель строит разметку и берёт на себя ARIA-контракт:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import Listbox from '@/shared/ui/Listbox.vue'

const cities = [
  { value: 'msk', label: 'Москва' },
  { value: 'spb', label: 'Санкт-Петербург' },
  { value: 'kzn', label: 'Казань' },
]

const city = ref<string | null>(null)
</script>

<template>
  <Listbox
    v-slot="{ options, activeIndex, optionId, select, onKeydown }"
    :options="cities"
    :model-value="city"
    @update:model-value="city = $event"
  >
    <ul
      role="listbox"
      tabindex="0"
      aria-label="Город"
      :aria-activedescendant="optionId(activeIndex)"
      @keydown="onKeydown"
    >
      <li
        v-for="(option, index) in options"
        :id="optionId(index)"
        :key="option.value"
        role="option"
        :aria-selected="option.value === city"
        @click="select(index)"
      >
        {{ option.label }}
      </li>
    </ul>
  </Listbox>

  <p>Выбрано: {{ city ?? 'ничего' }}</p>
</template>
```

## Типизация слот-пропсов

`defineSlots` (Vue 3.3+) описывает контракт для IDE и `vue-tsc`: потребитель видит имена и типы slot props.

```ts
defineSlots<{
  default: (props: {
    options: Option[]
    activeIndex: number
    activeOption: Option | undefined
    optionId: (index: number) => string
    select: (index: number) => void
    onKeydown: (event: KeyboardEvent) => void
  }) => unknown
}>()
```

Без `defineSlots` слот-пропсы остаются `any` в шаблоне потребителя — теряется главное преимущество явного контракта.

## Renderless или композабл

| | Renderless-компонент | Композабл |
|---|---|---|
| Что переиспользует | поведение и контракт разметки | состояние и функции |
| Где живёт разметка | у потребителя | у потребителя |
| Обязательные ARIA-атрибуты | задаются через slot props и id | ничем не связаны |
| Несколько экземпляров | независимое состояние у каждого | по одному на вызов |
| Типизация контракта | `defineSlots` | возвращаемый тип функции |
| Тестирование | монтаж harness-компонента | вызов функции в `effectScope` |
| Когда выбирать | сложное поведение, разная разметка | загрузка данных, вычисления, побочные эффекты без DOM |

Грубое правило: если переиспользуется **только логика** — композабл; если логика **плюс обязательные обработчики и id для доступности** — renderless.

## Когда нужен

- Headless-компоненты дизайн-системы: listbox, combobox, menu, tooltip, disclosure.
- Поведение сложное, а разметка в разных местах разная (мобильная и десктопная версии).
- Нужно сохранить семантику: клавиатура, `aria-*`, управление фокусом.
- Несколько независимых экземпляров на странице.

## Когда не нужен

- Разметка одна и та же — обычный компонент с props проще и читаемее.
- Нужна только загрузка/кэш данных — берите композабл.

## Ловушки

- Renderless не гарантирует доступность: если потребитель не навесит `role` и `aria-*`, получится «красиво, но невалидно». Документируйте обязательный контракт.
- Слот-пропсы — не глобальное состояние: при деструктуризации в `v-slot` значения обновляются вместе со слотом, но мутировать их нельзя.
- Фокус и `scrollIntoView` требуют DOM-ссылки у потребителя; компонент не может сделать это за него.

## Связанное

- [[Slots & Scoped Slots]]
- [[Composables (Vue Core)]]
- [[Accessibility (a11y) & vue-a11y]]
- [[Reka UI (formerly Radix Vue)]]
- [[Compound Components (Vue)]]
