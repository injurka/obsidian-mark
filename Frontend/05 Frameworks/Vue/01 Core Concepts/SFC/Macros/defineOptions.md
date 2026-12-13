---
type: note
tags:
  - vue/core
  - vue/core/macros
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# defineOptions

`defineOptions` — макрос компилятора (Vue 3.3+), который объявляет обычные опции компонента прямо в `<script setup>`: `inheritAttrs`, `name`, кастомные опции плагинов и прочее, что раньше требовало второго блока `<script>`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `defineOptions` — стабилен с 3.3.

Схема: вызов `defineOptions`, hoisting и опции компонента, на которые он влияет.

```mermaid
flowchart TD
    A["script setup"] --> B["вызов defineOptions"]
    B --> C["hoisting в модульную область"]
    C --> D["сгенерированный компонент"]
    D --> E["name"]
    D --> F["inheritAttrs"]
    D --> G["кастомные опции"]
    G --> H["$options в плагине или миксине"]
    E --> I["KeepAlive include и DevTools"]
    F --> J["fallthrough-атрибуты на вложенный узел"]
```

## Зачем макрос

`<script setup>` компилируется в `setup()` — у него нет места для опций уровня компонента. До 3.3 приходилось добавлять второй блок:

```vue
<!-- ❌ до 3.3: два script-блока ради одной опции -->
<script>
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
defineProps<{ label: string }>()
</script>
```

```vue
<!-- ✅ 3.3+: всё в одном блоке -->
<script setup lang="ts">
defineProps<{ label: string }>()

defineOptions({ inheritAttrs: false })
</script>
```

Второй `<script>` всё ещё нужен для того, что не выражается опциями: named exports, код, который должен выполниться один раз при импорте модуля.

## `inheritAttrs`

Самый частый кейс. Отключает автоматическое наследование fallthrough-атрибутов на корневой элемент, чтобы навесить их на вложенный узел вручную.

```vue
<!-- components/TextField.vue -->
<script setup lang="ts">
defineOptions({ inheritAttrs: false })
defineProps<{ label: string }>()
</script>

<template>
  <label class="field">
    <span>{{ label }}</span>
    <input v-bind="$attrs" />
  </label>
</template>
```

Без `inheritAttrs: false` атрибуты вроде `placeholder` и `@focus` попали бы на `<label>`, а не на `<input>`. Подробнее — [[Fallthrough Attributes & $attrs]].

## `name`

Имя компонента влияет на:

- матчинг в `include`/`exclude` у `<KeepAlive>`;
- рекурсивные компоненты (компонент, ссылающийся на себя по имени);
- читаемость в DevTools и в сообщениях об ошибках;
- `$options.name` в метриках и логах.

```vue
<script setup lang="ts">
defineOptions({ name: 'UserCard' })
</script>
```

С 3.2.34 SFC с `<script setup>` выводит имя из имени файла, поэтому явно задавать его нужно только когда имя файла не совпадает с желаемым (`index.vue`, обёртки, реэкспорты).

```vue
<!-- ❌ в KeepAlive include="UserCard" не сработает: имя выведено как "Index" -->
<!-- components/user-card/index.vue -->

<!-- ✅ имя задано явно -->
<script setup lang="ts">
defineOptions({ name: 'UserCard' })
</script>
```

## `customOptions`

Любые опции, которые читает не Vue, а плагин: метаданные для документации, флаги фича-тумблера, настройки layout.

```vue
<script setup lang="ts">
defineOptions({
  layout: 'dashboard',
  permissions: ['user:read'],
})
</script>
```

Читаются они из `$options` — в родительском коде, плагине или миксине:

```ts
import type { App } from 'vue'

export const layoutPlugin = {
  install(app: App) {
    app.mixin({
      mounted() {
        const layout = this.$options.layout as string | undefined
        if (layout) document.body.dataset.layout = layout
      },
    })
  },
}
```

`this.$options.layout` типизирован как `unknown`, поэтому в проекте обычно расширяют `ComponentCustomOptions`:

```ts
declare module 'vue' {
  interface ComponentCustomOptions {
    layout?: 'default' | 'dashboard' | 'auth'
    permissions?: string[]
  }
}
```

После этого `defineOptions({ layout: 'dashboard' })` проверяется типами, а `$options.layout` получает юнион вместо `any`.

## `defineOptions` vs `export default`

| Критерий | `defineOptions` | `export default` в `<script>` |
|---|---|---|
| Версия | 3.3+ | любая |
| Где живёт | внутри `<script setup>` | отдельный блок `<script>` |
| Доступ к локальным переменным | нет (hoisted) | да, но только к модульным |
| Реактивность опций | нет, это статика | нет |
| Named exports | нельзя | можно |
| Когда использовать | `inheritAttrs`, `name`, кастомные опции | экспорты, side effects модуля, legacy-интеграции |

Оба варианта можно совмещать: `defineOptions` для опций, обычный `<script>` — для экспортов и side effects модуля.

## Взаимодействие с другими макросами

`defineOptions` не заменяет специализированные макросы — каждый объявляет свою часть контракта:

| Что объявить | Макрос | В `defineOptions` не пишем |
|---|---|---|
| props | `defineProps` | `props` |
| события | `defineEmits` | `emits` |
| модель | `defineModel` | `modelValue`, `update:*` |
| слоты (типы) | `defineSlots` | `slots` |
| публичный API | `defineExpose` | `expose` |
| `inheritAttrs`, `name`, кастомные | `defineOptions` | — |

```vue
<script setup lang="ts">
defineOptions({ name: 'PriceInput', inheritAttrs: false })
defineProps<{ currency?: string }>()
const model = defineModel<number>({ required: true })
const emit = defineEmits<{ invalid: [reason: string] }>()
</script>
```

Порядок макросов в файле не важен — компилятор обрабатывает их независимо. Главное: все они на верхнем уровне `<script setup>`, а не внутри условий.

## Ограничения

1. **Только объектный литерал.** Все значения должны быть доступны в модульной области — литералы или импорты. Локальные переменные `<script setup>` и вычисления на их основе не поддержаны (см. пункт 2).
2. **Hoisting.** Опции поднимаются в модульную область: локальные переменные `<script setup>` недоступны.

```ts
// ❌ ошибка: name — локальная переменная, а не литерал
const componentName = 'UserCard'
defineOptions({ name: componentName })

// ✅ литерал или импортированная константа
defineOptions({ name: 'UserCard' })
```

3. **Один вызов на компонент.** Несколько вызовов не объединяются — оставь один объект.
4. **Это не runtime-API.** В `setup()` функции `defineOptions` нет, импортировать её из `vue` нельзя (как и остальные макросы).
5. **Не реактивно.** Опции читаются один раз при создании компонента; менять их в рантайме бессмысленно.

## Пример: компонент с кастомной опцией и именем

```vue
<!-- components/WidgetChart.vue -->
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

defineOptions({
  name: 'WidgetChart',
  inheritAttrs: false,
  layout: 'dashboard',
})

const props = defineProps<{ series: number[] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

onMounted(() => {
  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  // ... отрисовка props.series
})
</script>

<template>
  <div class="widget">
    <canvas ref="canvas" v-bind="$attrs" />
  </div>
</template>
```

## Связанное

- [[Macros]]
- [[script setup]]
- [[Fallthrough Attributes & $attrs]]
- [[defineProps (Destructure & Defaults)]]
- [[KeepAlive]]
