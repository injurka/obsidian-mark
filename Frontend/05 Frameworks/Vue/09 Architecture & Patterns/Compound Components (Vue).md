---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Compound Components (Vue)

Compound components — это набор компонентов, которые работают только вместе и делят неявный контекст: `Tabs`, `TabsList`, `TabsTrigger`, `TabsPanel`. Потребитель собирает API как обычную разметку, а вложенные части сами знают, к какому `Tabs` относятся.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). Нужны `provide`/`inject`, `InjectionKey` и `useId()` (3.5) для SSR-стабильных id. Паттерн стабильный, экспериментальных API нет.

## Зачем

Props-конфиг (`<Tabs :items="items" />`) удобен, пока разметка фиксирована. Как только нужны иконки в триггерах, бейджи, разный порядок панелей или вложенные компоненты, конфиг превращается в набор render-функций и слотов с флагами. Compound даёт гибкость HTML и типобезопасный контекст.

## Контекст и InjectionKey

```ts
// shared/ui/tabs/context.ts
import { inject, type ComputedRef, type InjectionKey } from 'vue'

export interface TabsContext {
  selected: ComputedRef<string>
  select: (value: string) => void
  baseId: string
}

export const TabsKey: InjectionKey<TabsContext> = Symbol('Tabs')

export function useTabs(): TabsContext {
  const context = inject(TabsKey)
  if (!context) {
    throw new Error('Компонент Tabs* должен находиться внутри <Tabs>')
  }
  return context
}
```

`InjectionKey<T>` связывает тип значения у провайдера и потребителя: если положить не тот объект, `vue-tsc` сообщит об ошибке. Строковый ключ такой проверки не даёт.

## Корневой компонент

```vue
<!-- shared/ui/tabs/Tabs.vue -->
<script setup lang="ts">
import { computed, provide, useId } from 'vue'
import { TabsKey } from './context'

const model = defineModel<string>({ default: '' })
const baseId = useId()

provide(TabsKey, {
  selected: computed(() => model.value),
  select: (value: string) => {
    model.value = value
  },
  baseId,
})
</script>

<template>
  <div class="tabs">
    <slot />
  </div>
</template>
```

Наружу отдаётся `ComputedRef`, а не изменяемый `ref`: менять выбор можно только через `select`. Это защищает инвариант «одна активная вкладка» и упрощает отладку.

## Части

```vue
<!-- shared/ui/tabs/TabsList.vue -->
<script setup lang="ts">
import { useTabs } from './context'

const { baseId } = useTabs()
</script>

<template>
  <div :id="`${baseId}-list`" role="tablist">
    <slot />
  </div>
</template>
```

```vue
<!-- shared/ui/tabs/TabsTrigger.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useTabs } from './context'

const props = defineProps<{ value: string }>()
const { selected, select, baseId } = useTabs()

const isSelected = computed(() => selected.value === props.value)
</script>

<template>
  <button
    :id="`${baseId}-tab-${value}`"
    type="button"
    role="tab"
    :aria-selected="isSelected"
    :aria-controls="`${baseId}-panel-${value}`"
    :tabindex="isSelected ? 0 : -1"
    @click="select(value)"
  >
    <slot />
  </button>
</template>
```

```vue
<!-- shared/ui/tabs/TabsPanel.vue -->
<script setup lang="ts">
import { computed } from 'vue'
import { useTabs } from './context'

const props = defineProps<{ value: string }>()
const { selected, baseId } = useTabs()

const isSelected = computed(() => selected.value === props.value)
</script>

<template>
  <div
    v-if="isSelected"
    :id="`${baseId}-panel-${value}`"
    role="tabpanel"
    :aria-labelledby="`${baseId}-tab-${value}`"
    tabindex="0"
  >
    <slot />
  </div>
</template>
```

## Использование

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Tabs, TabsList, TabsTrigger, TabsPanel } from '@/shared/ui/tabs'

const tab = ref('profile')
</script>

<template>
  <Tabs v-model="tab">
    <TabsList>
      <TabsTrigger value="profile">Профиль</TabsTrigger>
      <TabsTrigger value="billing">Оплата</TabsTrigger>
    </TabsList>
    <TabsPanel value="profile">Данные пользователя</TabsPanel>
    <TabsPanel value="billing">История платежей</TabsPanel>
  </Tabs>
</template>
```

Схема: корневой `Tabs` создаёт контекст, части находят его через `inject`; панели и триггеры не общаются друг с другом напрямую.

```mermaid
flowchart TD
  R["Tabs: model и baseId"] -->|"provide TabsKey"| L["TabsList"]
  R --> P1["TabsPanel value=profile"]
  R --> P2["TabsPanel value=billing"]
  L --> T1["TabsTrigger value=profile"]
  L --> T2["TabsTrigger value=billing"]
  T1 -.->|"inject: selected, select"| R
  P1 -.->|"inject: selected"| R
```

## Сравнение с props-конфигом

| Критерий | Compound | Props-конфиг |
|---|---|---|
| Гибкость разметки | высокая: любые элементы и порядок | ограничена схемой props |
| Типизация | `InjectionKey` + `defineProps` | один интерфейс |
| Ошибки использования | runtime-проверка в `useTabs` | ошибки типов при компиляции |
| Документация | нужен пример сборки | достаточно сигнатуры |
| Вложенность | естественная | требует слотов |
| Когда выбирать | дизайн-система, сложные виджеты | простые повторяемые блоки |

## Правила

- Контекст — только внутри фичи. `app.provide(TabsKey, ...)` превращает все вкладки в одну.
- `useTabs()` обязан бросать понятную ошибку: без неё `inject` вернёт `undefined` и упадёт позже, в непонятном месте.
- Не отдавайте в контекст мутабельный `ref`. Отдавайте `computed` + функции-команды.
- Слоты вместо `children`: Vue не передаёт дочерние узлы как данные, поэтому части — отдельные компоненты.
- Идентификаторы стройте от `useId()`, а не от глобального счётчика: SSR и несколько экземпляров на странице.

## Доступность

Пример даёт роли, `aria-selected`, `aria-controls`, `aria-labelledby` и roving `tabindex`. Для продакшена добавьте клавиатуру по WAI-ARIA APG: `ArrowLeft`/`ArrowRight`, `Home`, `End`, переход фокуса на активный триггер. Полная реализация — в headless-библиотеках вроде [[Reka UI (formerly Radix Vue)]]; здесь важна механика контекста, а не замена библиотеке.

## Связанное

- [[Provide & Inject]]
- [[Dependency Injection (Provide, Inject Pattern)]]
- [[Renderless Components]]
- [[Slots & Scoped Slots]]
- [[Reka UI (formerly Radix Vue)]]
