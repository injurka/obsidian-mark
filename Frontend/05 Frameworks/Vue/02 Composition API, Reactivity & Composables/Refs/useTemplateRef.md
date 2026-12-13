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

# useTemplateRef

`useTemplateRef()` получает шаблонный ref по строковому ключу без переменной с тем же именем. Появился в Vue 3.5 и считается предпочтительным: имя ref в шаблоне больше не связано с именем переменной, а тип выводится автоматически.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `useTemplateRef` — с 3.5; в 3.6 API не менялся, в Vapor работает так же.

## Сигнатура и поведение

```ts
function useTemplateRef<T>(key: string): Readonly<ShallowRef<T | null>>
```

```vue
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

const input = useTemplateRef<HTMLInputElement>('input')
onMounted(() => input.value?.focus())
</script>

<template>
  <input ref="input" />
</template>
```

Особенности:

- **shallow ref.** Реактивна только замена `.value`, вложенность не оборачивается — для DOM-узла это то, что нужно.
- **Только чтение.** `Readonly<ShallowRef<T | null>>`: записать элемент вручную нельзя, значение ставит рендерер.
- **`null` до монтирования** и после удаления элемента (`v-if`, размонтирование).
- **Ключ фиксируется при вызове.** `useTemplateRef(someRef.value)` не будет следить за `someRef` — это строка, прочитанная один раз.

## Динамические ID

Имя ref — статическая строка. Для коллекций и вычисляемых ключей используйте `:ref`-функцию:

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'

const rows = ref([{ id: 'row-1' }, { id: 'row-2' }])
const registry = new Map<string, HTMLElement>()

function setRowRef(id: string) {
  return (el: Element | null) => {
    if (el) registry.set(id, el as HTMLElement)
    else registry.delete(id)
  }
}

// статический одиночный элемент — обычный useTemplateRef
const panel = useTemplateRef<HTMLDivElement>('panel')
</script>

<template>
  <div v-for="row in rows" :key="row.id" :ref="setRowRef(row.id)">
    {{ row.id }}
  </div>
  <div ref="panel">Панель</div>
</template>
```

Правило: `useTemplateRef` — для статических имён, `:ref="fn"` — для коллекций и вычисляемых ключей. Реактивная смена ключа у `useTemplateRef` не документирована, полагаться на неё нельзя.

Схема: статический ключ useTemplateRef против динамического :ref-колбэка.

```mermaid
flowchart TD
  A["Нужен шаблонный ref"] --> B{"Имя статическое?"}
  B -->|"да"| C["useTemplateRef('input')"]
  C --> D["Ключ читается один раз при вызове"]
  D --> E["ref с тем же именем в шаблоне"]
  E --> F["ShallowRef: null до монтирования"]
  B -->|"нет"| G[":ref-колбэк setRowRef(id) для коллекции"]
  G --> H["Map или Set: ключ к элементу"]
  H --> I["Вызов с null при размонтировании"]
  G --> J["useTemplateRef не переключает ключ на лету"]
```

## Отличие от ref-по-имени

```ts
// до 3.5: имя переменной обязано совпадать с ref в шаблоне
const input = ref<HTMLInputElement | null>(null)

// 3.5+: имя задаётся строкой, переменная называется как удобно
const searchInput = useTemplateRef<HTMLInputElement>('search')
```

| | `ref(null)` по имени | `useTemplateRef('key')` |
|---|---|---|
| Совпадение имени | обязательно | нет |
| Тип | только явный generic | выводится из шаблона |
| Глубина | обычный ref (глубокий) | shallow |
| Запись из кода | можно (но не нужно) | нельзя |
| Несколько refов на одно имя | конфликт | осознанный ключ |
| Версия | все | 3.5+ |

Главный выигрыш — типизация: `vue-tsc` и IDE знают, на каком элементе стоит `ref="search"`, и подставляют `HTMLInputElement` вместо `HTMLElement | null`.

```ts
const el = useTemplateRef('search')
el.value?.focus() // тип известен без generic
```

Если шаблон и скрипт разъедутся (ref переименовали), TypeScript не всегда это поймает — ключ всё-таки строка.

## Типизация

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import Modal from './Modal.vue'

const input = useTemplateRef('input')        // автовывод из шаблона
const canvas = useTemplateRef<HTMLCanvasElement>('canvas') // явный generic

type ModalInstance = InstanceType<typeof Modal>
const modal = useTemplateRef<ModalInstance>('modal')

const anyChild = useTemplateRef<ComponentPublicInstance>('child')
</script>
```

Для generic-компонентов `InstanceType` не работает — нужен `ComponentExposed` из `vue-component-type-helpers`. См. [[Component Refs & defineExpose]].

## SSR

- `useTemplateRef()` создаёт ref, но на сервере `.value` остаётся `null`.
- Заполнение происходит только на клиенте, при монтировании.
- Код, читающий `.value`, должен быть в `onMounted` или в `watch` с проверкой на `null`.

```ts
const el = useTemplateRef<HTMLDivElement>('el')

onMounted(() => {
  measure(el.value) // только здесь элемент гарантированно есть
})
```

Обращение в `setup` или `onServerPrefetch` даст `null` без ошибки — и молчаливый баг. Само наличие `useTemplateRef` гидратацию не ломает: ref не попадает в разметку.

## Пример: фокус и скролл

```vue
<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef, watch } from 'vue'

const props = defineProps<{ items: string[] }>()
const search = useTemplateRef<HTMLInputElement>('search')
const list = useTemplateRef<HTMLUListElement>('list')

// 1. Фокус при монтировании
onMounted(() => search.value?.focus())

// 2. Скролл к последнему элементу при добавлении
watch(() => props.items.length, async () => {
  await nextTick() // ждём, пока DOM получит новый <li>
  const el = list.value
  if (el) el.scrollTop = el.scrollHeight
})

// 3. Прокрутить конкретный элемент в зону видимости
function reveal(index: number) {
  list.value?.children[index]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
</script>

<template>
  <input ref="search" placeholder="Поиск" />
  <ul ref="list">
    <li v-for="(item, i) in items" :key="item" :data-index="i">{{ item }}</li>
  </ul>
</template>
```

> [!tip] nextTick vs watchPostEffect
> Если нужно «сделать что-то после обновления DOM», `watchPostEffect` короче и не требует `await`. `nextTick` удобнее в обработчиках событий, где нет реактивного эффекта.

## Миграция

```diff
- import { ref } from 'vue'
- const input = ref<HTMLInputElement | null>(null)
+ import { useTemplateRef } from 'vue'
+ const input = useTemplateRef<HTMLInputElement>('input')
```

1. Заменить `ref<T | null>(null)` на `useTemplateRef<T>('имя')`.
2. Убедиться, что `ref="имя"` в шаблоне совпадает со строкой.
3. Убрать `.value = ...` — записывать в такой ref нельзя.
4. Проверить `v-for`: там по-прежнему массив, generic — `T[]`.

Что учесть:

- VueUse 15 **удалил** хелпер `templateRef`; миграция идёт на `useTemplateRef`.
- В Options API и без `<script setup>` выигрыша нет: остаётся `this.$refs` или переменная из `setup()`.
- В тестах `@vue/test-utils` refы работают как обычно: после `mount()` значение доступно.

```ts
// было (VueUse <= 14)
import { templateRef } from '@vueuse/core'
const el = templateRef<HTMLInputElement>('el')

// стало
import { useTemplateRef } from 'vue'
const el = useTemplateRef<HTMLInputElement>('el')
```

## Практика

**Упражнение.** Перевести компонент с `ref(null)` на `useTemplateRef`, добавить коллекцию и SSR-безопасное измерение — 30 минут.

1. Замените `const input = ref<HTMLInputElement | null>(null)` на `const input = useTemplateRef<HTMLInputElement>('input')`, уберите ручное присваивание и проверьте, что `vue-tsc` не требует generic — тип выводится из `ref="input"`.
2. Добавьте ref на дочерний компонент: `useTemplateRef<InstanceType<typeof Modal>>('modal')`, вызовите exposed-метод в `onMounted`. Проверьте, что без `defineExpose` метод недоступен.
3. Для списка строк сделайте `:ref="setRowRef(row.id)"` и `Map<string, HTMLElement>`; убедитесь, что при удалении строки элемент исчезает из `Map` — колбэк вызван с `null`.
4. Отрендерите компонент через `renderToString`: обращения к `.value` в `onMounted` не выполняются, ошибок нет. Добавьте `watchPostEffect` для скролла после обновления списка.

**Критерий готовности:**
- `Map` заполнена после `mount()` и очищается при удалении строки; `useTemplateRef` не используется для `v-for` с динамическими ключами.
- `renderToString` проходит без `Cannot read properties of null`, скролл срабатывает после патча DOM.

**Вопросы для самопроверки.**
1. Чем `useTemplateRef` отличается от `ref(null)` по имени?
   <details><summary>Ответ</summary>Имя задаётся строкой независимо от имени переменной, тип выводится из шаблона, а сам ref — shallow и только для чтения.</details>
2. Почему ключ фиксируется при вызове и почему ref доступен только для чтения?
   <details><summary>Ответ</summary>Аргумент — обычная строка, прочитанная один раз, поэтому смена ключа на лету не отслеживается. Значение ставит рендерер при монтировании и удалении; ручная запись рассинхронизировала бы ref с реальным DOM.</details>
3. Что лежит в `.value` у `useTemplateRef` внутри `v-for` и `v-if`?
   <details><summary>Ответ</summary>В `v-for` значение — массив элементов (как у ref по имени), поэтому generic — `T[]`; при динамических ключах надёжнее `:ref`-колбэк с `Map`. Внутри `v-if` — `null` до появления элемента и после его удаления.</details>

## Связанное

- [[Template Refs]] — базовый механизм, `$refs`, функция-ref
- [[Component Refs & defineExpose]] — ref на компоненте и публичный API
- [[nextTick()]] — ожидание обновления DOM
- [[watchPostEffect & watchSyncEffect]] — действия после патча DOM
- [[Server-Side Rendering (SSR)]] — почему на сервере ref пустой
