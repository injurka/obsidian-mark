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

# Component Refs & defineExpose

Ref на дочернем компоненте даёт доступ к его публичному экземпляру: методам, которые он решил показать, и данным. Инструмент мощный, но узкий — он создаёт жёсткую связь родителя и ребёнка и почти всегда проигрывает props/emit, если речь о данных.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `defineExpose` — стабильный макрос; автовывод типов для refов — 3.5 + language-tools 2.1+.

## ref на компоненте

```vue
<!-- Child.vue -->
<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
function focus() { /* ... */ }

defineExpose({ count, focus }) // публичный API
</script>
```

```vue
<!-- Parent.vue -->
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import Child from './Child.vue'

const child = useTemplateRef('child')
onMounted(() => child.value?.focus())
</script>

<template>
  <Child ref="child" />
</template>
```

`child.value` — не DOM-узел, а публичный экземпляр:

| Компонент | Что доступно через ref |
|---|---|
| `<script setup>` без `defineExpose` | ничего (закрыт) |
| `<script setup>` с `defineExpose` | только указанные ключи |
| Options API | весь `this`: data, computed, methods |
| Options API с `expose: [...]` | только перечисленные ключи |

Схема: что родитель реально получает через ref на компоненте.

```mermaid
flowchart TD
  P["Родитель: Child с ref child"] --> R["useTemplateRef('child')"]
  R --> Q{"Ребёнок ещё не смонтирован?"}
  Q -->|"да"| N["null"]
  Q -->|"нет"| E["Публичный экземпляр"]
  E --> X{"В ребёнке есть defineExpose?"}
  X -->|"нет"| Z["Ничего не доступно: компонент закрыт"]
  X -->|"да"| Y["Только перечисленные ключи"]
  Y --> M["Вызов метода: focus, open, scroll"]
  Y --> D["Чтение данных: refs развёрнуты"]
  M --> A{"Это данные или действие?"}
  A -->|"данные"| V["Лучше props и emit"]
  A -->|"действие с DOM"| OK["Ref оправдан"]
```

## defineExpose

```vue
<script setup lang="ts">
import { ref } from 'vue'

const a = 1
const b = ref(2)

// макрос компилятора: импортировать не нужно
defineExpose({ a, b })
</script>
```

Родитель получит `{ a: number, b: number }`: refs разворачиваются, как на обычном экземпляре.

- **Закрытость по умолчанию** — всё, что не перечислено, скрыто.
- **До `await`** — после асинхронной операции часть свойств может не попасть в публичный экземпляр.
- **Только верхний уровень** — вложенные объекты отдаются как есть, реактивность сохраняется.
- **Не заменяет типы** — типизация через `InstanceType`/`ComponentExposed`.

```ts
// ❌ expose после await
const data = await load()
defineExpose({ data })

// ✅ сначала expose, потом асинхронная работа
const data = ref(null)
defineExpose({ data })
data.value = await load()
```

## $refs и опция expose (Options API)

В Options API `this.$refs.child` даёт экземпляр целиком; опция `expose: ['publicMethod']` ограничивает доступ, как `defineExpose`. Без неё доступно всё — историческое поведение и главная причина, почему такие компоненты сложно рефакторить.

## expose vs props/events

| | `defineExpose` + ref | props / emits |
|---|---|---|
| Поток данных | напрямую, в обход | явный вниз/вверх |
| Связность | высокая: родитель знает внутренний API | низкая: есть контракт |
| Типизация | `InstanceType`/`ComponentExposed` | из `defineProps` |
| Тестируемость | монтировать весь компонент | по контракту |
| Когда оправдано | фокус, скролл, измерение, анимации | данные и состояние |

Правило: родитель передаёт данные — props; ребёнок сообщает о событии — emit; родителю нужно действие над DOM или сложным внутренним состоянием — ref.

## Когда это антипаттерн

```ts
// ❌ родитель управляет данными ребёнка
child.value.items.push(newItem)
child.value.loading = true
child.value.fetchData()

// ✅ данные через props, изменения через emit
<Child :items="items" :loading="loading" @add="onAdd" />
```

Признаки, что пора переделать: родитель читает и пишет внутренние поля; в `defineExpose` больше трёх методов «на всякий случай»; родитель вызывает метод в `watch`, чтобы синхронизировать состояние; тесты требуют знать внутренности ребёнка.

Исключения, где ref — норма: фокус и выделение, скролл к элементу, императивные библиотеки (карта, редактор, чарт), проигрывание анимации, закрытие модалки из родителя (чаще достаточно `v-model:open`).

## ref на компоненте с generic

`InstanceType<typeof Comp>` для generic-компонентов не работает. Нужен `ComponentExposed` из `vue-component-type-helpers`:

```vue
<!-- MyGenericModal.vue -->
<script setup lang="ts" generic="ContentType extends string | number">
import { ref } from 'vue'

const content = ref<ContentType | null>(null)
const open = (newContent: ContentType) => (content.value = newContent)

defineExpose({ open })
</script>
```

```vue
<!-- Parent.vue -->
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { ComponentExposed } from 'vue-component-type-helpers'
import MyGenericModal from './MyGenericModal.vue'

const modal = useTemplateRef<ComponentExposed<typeof MyGenericModal>>('modal')
const show = () => modal.value?.open('hello')
</script>

<template>
  <MyGenericModal ref="modal" />
</template>
```

> [!tip] Автовывод типов
> С `@vue/language-tools` 2.1+ тип статического refа выводится автоматически; `ComponentExposed` нужен в крайних случаях — динамические компоненты, не-SFC, сложные generic-цепочки.

## Пример: модалка

```vue
<!-- Modal.vue -->
<script setup lang="ts">
import { useTemplateRef } from 'vue'

const props = defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

function open() { dialog.value?.showModal() }
function close() { dialog.value?.close() } // emit придёт из @close

defineExpose({ open, close })
</script>

<template>
  <!-- нативное событие close приходит и при Esc -->
  <dialog ref="dialog" @close="emit('close')">
    <h2>{{ props.title }}</h2>
    <slot />
    <button @click="close">Закрыть</button>
  </dialog>
</template>
```

```vue
<!-- Parent.vue -->
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import Modal from './Modal.vue'

const modal = useTemplateRef<InstanceType<typeof Modal>>('modal')
</script>

<template>
  <button @click="modal?.open()">Открыть</button>
  <Modal ref="modal" title="Настройки"><p>Контент</p></Modal>
</template>
```

Ref здесь оправдан: `<dialog>` требует императивных `showModal()`/`close()`, а состояние «открыто» живёт в нативном элементе.

## Ограничения

| Ситуация | Поведение ref |
|---|---|
| Ребёнок под `v-if` | `null`, пока условие ложно |
| `defineAsyncComponent` | `null` до загрузки, затем экземпляр |
| `<Suspense>` | экземпляр после резолва |
| `KeepAlive` | ref на активный экземпляр; DOM при деактивации отвязан |
| `Teleport` | ref работает, DOM-узел в другом месте |

> [!warning] Не храните экземпляр в `reactive`
> Экземпляр компонента — сложный объект с циклическими ссылками. В `reactive` он станет прокси, что ломает внутренние проверки и тормозит. Используйте `ref`/`useTemplateRef` или `shallowRef`.

## Связанное

- [[defineExpose]] — макрос и базовый синтаксис
- [[Template Refs]] — общий механизм шаблонных refов
- [[useTemplateRef]] — как получить ref на компонент в 3.5+
- [[Props & One-Way Data Flow]] — альтернатива через данные
- [[Component Events & Emits]] — альтернатива через события
