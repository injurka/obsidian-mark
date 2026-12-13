---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/refs
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Template Refs

Шаблонный ref — прямой доступ к DOM-элементу или экземпляру дочернего компонента. Декларативный рендеринг Vue не требует ручной работы с DOM, но фокус, измерения, скролл и сторонние библиотеки без этого невозможны.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). Предпочтительный способ — `useTemplateRef()` (3.5+), `ref(null)` по-прежнему работает.

Схема: путь от атрибута ref в шаблоне до DOM-узла или экземпляра компонента.

```mermaid
flowchart TD
  T["Атрибут ref в шаблоне"] --> S["Скрипт: ref(null) или useTemplateRef"]
  S --> M{"Элемент смонтирован?"}
  M -->|"нет"| N["null: setup и первый рендер"]
  M -->|"да"| D{"Что за элемент?"}
  D -->|"DOM-узел"| E["HTMLElement: focus, scroll, measure"]
  D -->|"компонент"| C["Публичный экземпляр по defineExpose"]
  D -->|"v-for"| A["Массив элементов, порядок не гарантирован"]
  E --> X["v-if стал false или размонтирование"]
  C --> X
  A --> X
  X --> N
```

## ref в шаблоне

`ref` — специальный атрибут, как `key`. Значение связывается с ref в `<script setup>` по имени:

```vue
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

// имя должно совпадать со значением ref в шаблоне
const input = useTemplateRef<HTMLInputElement>('my-input')

onMounted(() => input.value?.focus())
</script>

<template>
  <input ref="my-input" />
</template>
```

До 3.5 и до сих пор валидно — ref с тем же именем, что переменная:

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
const input = ref<HTMLInputElement | null>(null)
onMounted(() => input.value?.focus())
</script>

<template>
  <input ref="input" />
</template>
```

> [!info] Без `<script setup>`
> В `setup()` ref нужно вернуть: `return { input }`. Иначе шаблон не увидит переменную.

## Доступ только после монтирования

Ref заполняется, когда элемент создан и вставлен в DOM. До этого там `null`:

```ts
console.log(input.value)                    // null — во время setup
onMounted(() => console.log(input.value))   // <input>
```

В шаблоне `{{ input?.offsetHeight }}` на первом рендере тоже получит `null`. При удалении элемента (`v-if`, `v-for`) Vue обнуляет ref, поэтому безопасный доступ — через `?.`:

```ts
watchEffect(() => {
  if (input.value) input.value.focus()
  // иначе: ещё не смонтирован или уже удалён
})
```

## ref на компоненте

На компоненте ref даёт экземпляр, а не DOM-узел:

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import Child from './Child.vue'

const child = useTemplateRef('child')
// child.value — публичный экземпляр <Child />
</script>

<template>
  <Child ref="child" />
</template>
```

Что доступно — решает `defineExpose` в ребёнке. Подробно — [[Component Refs & defineExpose]].

## ref на v-for (массив)

Если `ref` стоит на элементе в `v-for`, Vue собирает массив:

```vue
<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'

const list = ref(['a', 'b', 'c'])
const items = useTemplateRef<HTMLLIElement[]>('items')

onMounted(() => {
  console.log(items.value?.length) // 3
  items.value?.[0]?.scrollIntoView()
})
</script>

<template>
  <ul>
    <li v-for="item in list" :key="item" ref="items">{{ item }}</li>
  </ul>
</template>
```

До 3.5 массив объявлялся явно: `const itemRefs = ref<HTMLLIElement[]>([])`.

> [!warning] Порядок не гарантирован
> Документация Vue прямо предупреждает: массив ref не гарантирует порядок исходного массива. Нужен порядок — используйте `:ref`-функцию и ключ или сопоставляйте по `data-id`.

```ts
// функция-ref: контроль над коллекцией
const itemRefs = new Map<string, HTMLLIElement>()

function setItemRef(id: string) {
  return (el: Element | null) => {
    if (el) itemRefs.set(id, el as HTMLLIElement)
    else itemRefs.delete(id)
  }
}
```

Функция вызывается на каждом обновлении и при размонтировании (с `null`); внутри не должно быть тяжёлой работы или записи в реактивное состояние.

## ref внутри v-if

Пока условие ложно, элемента нет и ref равен `null` — это нормальное состояние:

```vue
<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'

const open = ref(false)
const panel = useTemplateRef<HTMLDivElement>('panel')

// сработает при появлении и исчезновении элемента
watch(panel, (el) => { el?.focus() })
</script>

<template>
  <button @click="open = true">Открыть</button>
  <div v-if="open" ref="panel" tabindex="-1">Панель</div>
</template>
```

> [!danger] Проверяйте на null
> `panel.value.focus()` при выключенном `v-if` — `TypeError: Cannot read properties of null`. В проде выглядит как «иногда падает при быстром клике».

## Функция-ref

Вместо строки можно передать функцию: `:ref="setInputRef"`. Она вызывается на каждом обновлении и при размонтировании (с `null`). Нужна для динамических имён, коллекций в `Map`/`Set` и нескольких элементов с одной логикой; внутри не должно быть тяжёлой работы или записи в состояние, которое снова вызывает рендер.

```ts
const el = ref<HTMLInputElement | null>(null)
const setInputRef = (value: Element | null) => {
  el.value = value as HTMLInputElement | null
}
```

## $refs (Options API)

В Options API шаблонные refs доступны через `this.$refs.input` и `this.$refs.items` (массив для `v-for`). В Composition API `$refs` напрямую нет: `getCurrentInstance()?.refs` — внутренний API, в Vapor возвращает `null` и может измениться. Правильный путь — `useTemplateRef` или ref-переменная.

## Ограничения

| Ограничение | Следствие |
|---|---|
| Только после монтирования | в `setup()` и на первом рендере — `null` |
| Не работает на SSR | на сервере DOM нет, ref останется `null` |
| `null` при `v-if` | нужна проверка или `watch` на ref |
| Порядок в `v-for` не гарантирован | не полагайтесь на индекс |
| Не глубоко реактивен | замена элемента обновит ref, мутация свойств — нет |

```ts
// ❌ ref не помогает следить за стилями элемента
watch(() => el.value?.style.height, () => {}) // не сработает

// ✅ ResizeObserver / useElementSize из VueUse
```

## Типизация

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import Child from './Child.vue'

// DOM-элемент: конкретный интерфейс + null
const input = ref<HTMLInputElement | null>(null)

// 3.5+: тип выводится из шаблона
const auto = useTemplateRef('auto')

// если вывод невозможен — явный generic
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

// компонент: InstanceType от типа компонента
type ChildInstance = InstanceType<typeof Child>
const child = ref<ChildInstance | null>(null)

// если конкретный тип не важен
const anyChild = useTemplateRef<ComponentPublicInstance>('any')
</script>
```

Автовывод работает в SFC с `@vue/language-tools` 2.1+ (Vue 3.5): тип берётся из элемента или компонента, на котором стоит `ref`. В остальных случаях нужен явный generic.

> [!tip] `?.` обязателен
> При `strictNullChecks` TypeScript заставит проверять `null`. Это не формальность: ref действительно может быть `null` между рендерами.

## Связанное

- [[useTemplateRef]] — предпочтительный API для шаблонных refов в 3.5+
- [[Component Refs & defineExpose]] — доступ к методам дочернего компонента
- [[nextTick()]] — как дождаться обновления DOM
- [[Template Syntax & Data Binding]] — базовый синтаксис шаблонов
- [[script setup]] — почему refы видны в шаблоне
