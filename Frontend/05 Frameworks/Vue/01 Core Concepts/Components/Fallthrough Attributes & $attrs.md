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

# Fallthrough Attributes & $attrs

Fallthrough-атрибуты — всё, что родитель повесил на компонент, но компонент не объявил как prop или emit: `class`, `style`, `id`, `data-*`, `aria-*`, нативные слушатели. При одном корневом узле Vue сам переносит их на этот узел; при нескольких — требует явного `v-bind="$attrs"`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Автоматическое наследование

```vue
<!-- components/MyButton.vue -->
<template>
  <button>Нажми</button>
</template>
```

```vue-html
<MyButton class="large" id="save" />
<!-- итоговый DOM -->
<button class="large" id="save">Нажми</button>
```

Правила:

1. Наследуется только на **корневой** узел с одним элементом.
2. Если корень сам является компонентом, атрибуты пробрасываются дальше по цепочке.
3. Объявленные props и слушатели объявленных emits «съедаются» компонентом и в `$attrs` не попадают.
4. Проброшенные атрибуты могут стать props у дочернего компонента, если он их объявил.

Схема: как Vue решает судьбу каждого атрибута — prop, компонентное событие, `$attrs` или warning.

```mermaid
flowchart TD
  R["Родитель вешает атрибуты на компонент"] --> Q{"объявлен в defineProps?"}
  Q -->|"да"| P["prop: типы, дефолты, валидация"]
  Q -->|"нет"| E{"слушатель объявленного emit?"}
  E -->|"да"| EV["компонентное событие, в attrs не попадает"]
  E -->|"нет"| AT["$attrs"]
  AT --> N{"сколько корневых узлов?"}
  N -->|"один"| ROOT["автонаследование на корневой узел"]
  N -->|"несколько"| W["warning, нужен явный v-bind"]
  ROOT --> M["class и style сливаются, скаляры перекрывает родитель"]
  P --> OFF["inheritAttrs: false отключает автонаследование"]
  OFF --> X["v-bind на нужный вложенный элемент"]
```

## Слияние `class` и `style`

`class` и `style` не перезаписывают друг друга, а объединяются: сначала идут собственные значения компонента, затем унаследованные.

```vue-html
<!-- MyButton: <button class="btn" style="color: red"> -->
<MyButton class="large" style="font-weight: bold" />
<!-- результат -->
<button class="btn large" style="color: red; font-weight: bold">…</button>
```

Конфликт по одному и тому же CSS-свойству решается в пользу родителя: его `style` применяется позже.

## Слушатели `v-on` в attrs

Нативный слушатель из родителя попадает в `$attrs` как `onClick` и вешается на корневой элемент. Если у корня уже есть свой обработчик — сработают оба.

```vue-html
<MyButton @click="onClick" />
```

```vue
<script setup lang="ts">
// MyButton.vue: оба обработчика вызовутся при клике
function internal() { /* ... */ }
</script>

<template>
  <button @click="internal">Нажми</button>
</template>
```

Для компонентных событий правило другое: объявленные в `emits` слушатели на корень не уходят — иначе клик по кнопке дважды «всплывал» бы в родителя как компонентное событие.

## Отключение: `inheritAttrs: false`

Нужно, когда атрибуты должны попасть не на корень, а на вложенный элемент: обёртка с `div` вокруг `input`, кнопка с иконкой, поле с подписью.

```vue
<script setup lang="ts">
defineOptions({ inheritAttrs: false })
</script>

<template>
  <div class="field">
    <label>Имя</label>
    <input v-bind="$attrs" />
  </div>
</template>
```

`v-bind` без аргумента разворачивает объект в набор атрибутов. Без `inheritAttrs: false` атрибуты попали бы на `div`, а не на `input` (и при этом всё равно попали бы на `div`, даже если продублировать `v-bind` на инпут).

`defineOptions` доступен с 3.3; до него нужен был второй блок `<script>` с `export default { inheritAttrs: false }`.

## `$attrs` в шаблоне и `useAttrs()`

```vue-html
<span>Все атрибуты: {{ $attrs }}</span>
```

```vue
<script setup lang="ts">
import { useAttrs } from 'vue'

const attrs = useAttrs()
console.log(attrs.id, attrs['data-testid']) // регистр сохраняется как в разметке
</script>
```

| Свойство | Поведение |
|---|---|
| Регистр ключей | как в разметке: `foo-bar`, а не `fooBar` |
| Слушатель `@click` | функция в `attrs.onClick` |
| Реактивность | **нет**: объект всегда актуален, но `watch` на него не сработает |
| Обновление | каждое обновление компонента даёт новый объект |
| `class`/`style` | нормализованные значения (строка/массив/объект) |

Если нужна реакция на изменение атрибутов, используй `onUpdated()` и читай `attrs` там — либо заведи настоящий prop. `watch(() => attrs.x)` не работает: причина — оптимизация, объект не оборачивается в прокси.

## Кто побеждает при конфликте

| Что столкнулось | Результат |
|---|---|
| `class` компонента + `class` родителя | объединение, классы родителя в конце |
| `style` компонента + `style` родителя | объединение, свойства родителя перекрывают |
| обычный атрибут компонента (`type="text"`) и родителя (`type="email"`) | побеждает родитель |
| `v-on` у корня и `v-on` из attrs | вызываются оба |
| атрибут объявлен как prop | в `$attrs` не попадает, работает как prop |

Механика: fallthrough-атрибуты подмешиваются к props корневого vnode вторым аргументом, поэтому для скалярных ключей «поздний» побеждает.

## Несколько корневых узлов

Фрагментный компонент не наследует атрибуты автоматически — Vue не знает, к какому узлу их отнести, и пишет warning в dev.

```vue-html
<!-- ❌ warning: Extraneous non-props attributes … -->
<CustomLayout id="layout" @click="changeValue" />
```

```vue
<!-- ✅ явно указываем, куда вешать -->
<template>
  <header>…</header>
  <main v-bind="$attrs">…</main>
  <footer>…</footer>
</template>
```

`inheritAttrs: false` warning не отменяет — он отменяет автонаследование, но при нескольких корнях его и так нет. Явный `v-bind="$attrs"` warning подавляет.

## Пример: обёртка над input

```vue
<!-- components/TextField.vue -->
<script setup lang="ts">
import { computed, useAttrs } from 'vue'

defineOptions({ inheritAttrs: false })

interface Props {
  label: string
  error?: string
}

const props = defineProps<Props>()
const attrs = useAttrs()

// id из attrs нужен, чтобы связать label и input
const inputId = computed(() => (attrs.id as string | undefined) ?? `field-${props.label}`)
</script>

<template>
  <div class="text-field" :class="{ 'text-field--error': props.error }">
    <label :for="inputId">{{ props.label }}</label>
    <input :id="inputId" v-bind="attrs" class="text-field__input" />
    <p v-if="props.error" class="text-field__error">{{ props.error }}</p>
  </div>
</template>
```

```vue-html
<TextField
  label="Email"
  type="email"
  placeholder="you@example.com"
  autocomplete="email"
  @focus="onFocus"
  :error="errors.email"
/>
```

Что происходит:

- `label`, `error` — props, в `$attrs` не попадают.
- `type`, `placeholder`, `autocomplete`, `@focus`, `class` от родителя — в `$attrs`, уходят на `input`.
- `class` родителя сольётся с `text-field__input`.

> [!warning] Не вешай `$attrs` дважды
> `v-bind="$attrs"` на двух элементах продублирует `id` и слушатели. Один объект — одно место.

## attrs vs props: коротко

| | props | attrs |
|---|---|---|
| Объявление | `defineProps` | отсутствует |
| Валидация и типы | да | нет |
| Реактивность объекта | да | нет |
| Регистр в JS | camelCase | как в разметке |
| Наследование корнем | нет | да (при одном корне) |
| Типичный пример | `value`, `items` | `class`, `id`, `aria-*`, `@click` |

## Связанное

- [[Props & One-Way Data Flow]]
- [[defineOptions]]
- [[Component Events & Emits]]
- [[Slots & Scoped Slots]]
- [[Component Refs & defineExpose]]
