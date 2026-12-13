---
type: note
tags:
  - vue/core
  - vue/core/components
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Dynamic Components

`<component :is="...">` подставляет компонент по значению переменной: одна точка монтирования, много разных компонентов. Это основной инструмент для табов, визардов, роутинга по «режиму» и плагинных зон, где набор экранов известен в рантайме.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Базовый синтаксис

```vue
<script setup lang="ts">
import { shallowRef } from 'vue'
import TabProfile from './TabProfile.vue'
import TabSettings from './TabSettings.vue'

const view = shallowRef(TabProfile) // объект компонента, не строка
</script>

<template>
  <component :is="view" />
</template>
```

`:is` принимает три вида значений:

- **объект компонента** (импортированный SFC или `defineComponent`) — предпочтительно;
- **строка** — имя зарегистрированного компонента либо тег нативного элемента (`'div'`, `'section'`);
- **`defineAsyncComponent(...)`** — ленивая обёртка, тоже объект.

## Строка или объект

| Критерий | Строка (`:is="'UserCard'"`) | Объект (`:is="UserCard"`) |
|---|---|---|
| Регистрация | обязательна: `app.component` или `components` | не нужна, достаточно импорта |
| Tree-shaking | нет: бандлер не знает, что используется | да: неиспользуемый импорт вырезается |
| Опечатка в имени | тихо отрендерит нативный тег + warning | ошибка компиляции/типов |
| Типизация props | нет | полная |
| Динамический набор из данных | удобно (`'tab-a'` из JSON) | нужен маппинг строка → компонент |
| Когда использовать | конфиг/плагины, где имена приходят извне | весь обычный код |

Правило: в приложении — объекты; строки — только на границе, где имена приходят из данных (CMS, JSON-схема, плагин), и сразу через явную карту.

```ts
// безопасный мост «строка из данных → компонент»
const registry = { profile: TabProfile, settings: TabSettings } as const
const view = computed(() => registry[props.tab] ?? TabProfile)
```

## Регистрация

```ts
// глобально: доступно по строке в любом шаблоне
app.component('UserCard', UserCard)
```

```vue
<script setup lang="ts">
// локально: импорт уже делает компонент доступным в шаблоне
import UserCard from './UserCard.vue'
</script>
```

В `<script setup>` отдельная опция `components` не нужна — импорт сам регистрирует компонент локально. Опция остаётся для `defineComponent` и для случаев, когда нужно переименовать тег.

## `:is` с async-компонентом

```vue
<script setup lang="ts">
import { defineAsyncComponent, shallowRef } from 'vue'

const HeavyChart = defineAsyncComponent(() => import('./HeavyChart.vue'))
const view = shallowRef(HeavyChart)
</script>

<template>
  <Suspense>
    <component :is="view" :data="series" />
  </Suspense>
</template>
```

`defineAsyncComponent` — это компонент, поэтому он спокойно живёт в `:is`. Ошибки загрузки и таймауты настраиваются опциями (`loader`, `timeout`, `errorComponent`, `delay`), см. [[defineAsyncComponent]]. `<Suspense>` до сих пор **экспериментален**.

## `KeepAlive` вокруг

По умолчанию при смене `:is` старый компонент размонтируется, и его состояние теряется: счётчик сбросится, введённый текст пропадёт. Обёртка `<KeepAlive>` кэширует инстансы.

```vue-html
<KeepAlive>
  <component :is="view" />
</KeepAlive>
```

Подробности (include/exclude/max, activated/deactivated) — в [[KeepAlive]].

Схема: что происходит с инстансом при смене `:is` — с `KeepAlive` и без, и какую роль играет `:key`.

```mermaid
flowchart TD
  S["Смена значения :is"] --> R["render: VNode другого типа"]
  R --> Q{"KeepAlive вокруг?"}
  Q -->|"нет"| U["unmount старого инстанса, state потерян"]
  U --> M["mount нового: state с нуля"]
  Q -->|"да"| D["deactivated: инстанс и DOM уходят в кэш"]
  X["key различает записи кэша: новый key — новый инстанс"] -.-> D
  D --> A["возврат из кэша: activated, state сохранён"]
```

## `shallowRef` и `markRaw` для компонентов

Компонент — это объект (или функция). Если положить его в `ref`, Vue сделает его глубоко реактивным: лишние прокси, потеря ссылочной идентичности и предупреждение о компоненте, ставшем реактивным объектом.

```ts
// ❌ глубокий proxy над определением компонента
const view = ref(TabProfile)

// ✅ реактивен только .value
const view = shallowRef(TabProfile)

// ✅ альтернатива: пометить сам объект
const view = ref(markRaw(TabProfile))
```

`shallowRef` предпочтительнее: смена компонента — это замена `.value`, а внутренности определения компонента реактивными быть не должны.

## Ключи и потеря состояния

```vue-html
<!-- смена :key принудительно пересоздаёт инстанс -->
<component :is="view" :key="recordId" />
```

| Задача | Решение |
|---|---|
| Сохранить состояние между переключениями | `<KeepAlive>` |
| Сбросить состояние при смене сущности | `:key="entity.id"` |
| Пересоздать тот же компонент по кнопке | менять `:key` (счётчик) |
| Не кэшировать тяжёлый экран | `KeepAlive :exclude`, либо не оборачивать |

`key` участвует и в кэше `KeepAlive`: один и тот же компонент с разными ключами — это разные записи кэша.

## Пример: табы

```vue
<!-- components/TabsView.vue -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import type { Component } from 'vue'
import TabOverview from './TabOverview.vue'
import TabActivity from './TabActivity.vue'
import TabSettings from './TabSettings.vue'

type TabName = 'overview' | 'activity' | 'settings'

const tabs: { name: TabName; label: string; component: Component }[] = [
  { name: 'overview', label: 'Обзор', component: TabOverview },
  { name: 'activity', label: 'Активность', component: TabActivity },
  { name: 'settings', label: 'Настройки', component: TabSettings },
]

const active = shallowRef<TabName>('overview')
const view = computed(() => tabs.find((t) => t.name === active.value)!.component)
</script>

<template>
  <nav class="tabs" role="tablist">
    <button
      v-for="tab in tabs"
      :key="tab.name"
      role="tab"
      :aria-selected="active === tab.name"
      :class="{ 'is-active': active === tab.name }"
      @click="active = tab.name"
    >
      {{ tab.label }}
    </button>
  </nav>

  <KeepAlive>
    <component :is="view" />
  </KeepAlive>
</template>
```

Импорт типа `Component` берётся из `vue` — в примере выше он уже в блоке импортов.

## Подводные камни

- **Строка без регистрации.** `:is="'UserCard'"` без `app.component` даст warning и нативный тег в DOM — в проде молча.
- **`ref` вместо `shallowRef`.** Глубокий прокси над определением компонента — лишняя работа и странные баги сравнения.
- **Ожидание сохранения состояния.** Без `KeepAlive` инстанс уничтожается при каждом переключении.
- **`:is` в in-DOM шаблоне.** Имена тегов там регистронезависимы: `<component :is="'UserCard'">` в HTML-шаблоне ищет `usercard`.
- **Тяжёлые компоненты в кэше.** `KeepAlive` без `max`/`exclude` удержит все вкладки в памяти.
- **`<component :is>` + `v-if`.** Проверяй непустое значение: `:is="view ?? null"` рендерит комментарий, а `undefined` даёт warning.

## Связанное

- [[KeepAlive]]
- [[defineAsyncComponent]]
- [[Components (Vue)]]
- [[ref & shallowRef]]
- [[Suspense (Experimental)]]
