---
type: note
tags:
  - vue/core
  - vue/core/essentials
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Рендеринг списков и key

`v-for` строит повторяющийся фрагмент по массиву, объекту, числу или итерируемому значению. `key` сообщает алгоритму согласования идентичность узла: от него зависит, какие DOM-узлы и экземпляры компонентов будут переиспользованы, а какие — уничтожены.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Синтаксис

```vue
<script setup lang="ts">
interface User {
  id: number
  name: string
  email: string
}

const props = defineProps<{
  users: User[]
  stats: Record<string, number>
}>()
</script>

<template>
  <!-- массив: элемент + индекс -->
  <ul>
    <li v-for="(user, index) in users" :key="user.id">
      {{ index + 1 }}. {{ user.name }}
    </li>
  </ul>

  <!-- объект: значение, ключ, индекс -->
  <dl>
    <template v-for="(value, key, index) in stats" :key="key">
      <dt>{{ index }}. {{ key }}</dt>
      <dd>{{ value }}</dd>
    </template>
  </dl>

  <!-- число: 1..n -->
  <span v-for="n in 5" :key="n">{{ n }}</span>

  <!-- строка и итерируемые значения (Map, Set, генераторы) -->
  <span v-for="char in 'Vue'" :key="char">{{ char }}</span>
</template>
```

Порядок аргументов для объекта фиксирован: `(value, key, index)`. Для массива — `(item, index)`. `in` и `of` взаимозаменяемы, `of` ближе к JS-синтаксису.

### v-for на `<template>`

`<template v-for>` позволяет повторять группу узлов без лишней обёртки. `key` в этом случае ставится **на сам `<template>`** — на дочерних элементах он не сработает:

```vue
<template>
  <template v-for="item in items" :key="item.id">
    <dt>{{ item.term }}</dt>
    <dd>{{ item.definition }}</dd>
  </template>
</template>
```

## key: зачем он нужен

Схема: путь от `v-for` до согласования узлов — где решается, переиспользуется узел или пересоздаётся.

```mermaid
flowchart TD
  A["v-for по массиву"] --> B{"key задан?"}
  B -->|"нет"| C["patch по индексу: текст перезаписан"]
  C --> D["state на позиции"]
  B -->|"да"| K{"key стабильный?"}
  K -->|"нет"| L["пересоздание списка"]
  K -->|"да"| F["keyed diff"]
  F --> G["префикс и суффикс"]
  G --> H["перемещения через LIS"]
  F --> I["key совпал: reuse"]
  F --> J["mount и unmount"]
```

По умолчанию Vue применяет стратегию **in-place patch**: при изменении порядка элементов он не перемещает DOM-узлы, а патчит каждый по индексу — «на этом месте должен быть такой элемент». Если данные переупорядочились, а `key` нет, Vue перезапишет содержимое существующих узлов вместо их перемещения.

С `key` включается keyed-алгоритм: Vue сопоставляет старый и новый списки по ключам, вычисляет минимальный набор перемещений (для устойчивого префикса/суффикса — через LIS) и переиспользует узлы с совпавшим ключом, а лишние — удаляет.

```vue
<ul>
  <li v-for="user in users" :key="user.id">{{ user.name }}</li>
</ul>
```

Требования к ключу: **стабильный, уникальный среди соседей, примитивный** (`string | number | symbol`). `Math.random()` и `Date.now()` в качестве ключа гарантируют полный пересоздание списка на каждом рендере.

## key как identity vs index

Индекс — не идентичность. Он описывает позицию, а не сущность, и при вставке/удалении/сортировке «съезжает».

```vue
<script setup lang="ts">
import { ref } from 'vue'

interface Item {
  id: number
  label: string
}

const items = ref<Item[]>([
  { id: 1, label: 'Первый' },
  { id: 2, label: 'Второй' },
  { id: 3, label: 'Третий' },
])

function removeFirst() {
  items.value.shift()
}
</script>

<template>
  <!-- ❌ key=index: после удаления первого элемента
       Vue переиспользует input[0], input[1] и просто перепишет value —
       текст, введённый пользователем, «переедет» к другому элементу -->
  <div v-for="(item, index) in items" :key="index">
    <label>{{ item.label }}</label>
    <input v-model="item.label" />
  </div>

  <!-- ✅ key=item.id: узлы следуют за сущностями, state остаётся при своём элементе -->
  <div v-for="item in items" :key="item.id">
    <label>{{ item.label }}</label>
    <input v-model="item.label" />
  </div>
</template>
```

Когда `index` допустим: список полностью статичен, не сортируется, не фильтруется и не содержит состояния внутри элемента (например, оглавление документа). Как только появляется `v-model`, `<details>`, анимация или компонент с локальным state — только стабильный id.

> [!warning] `key` обязателен для `v-for` в `eslint-plugin-vue` (`vue/require-v-for-key`), но линтер проверяет только наличие атрибута, а не его качество.

## Мутации массива vs замена

Реактивность Vue 3 построена на Proxy, поэтому перехватываются и мутирующие методы, и присваивание по индексу/`length`. Тем не менее разница между мутацией и заменой важна для производительности и предсказуемости.

**Мутирующие методы** (перехватываются, вызывают обновление): `push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`, а также присваивание `arr[i] = x` и `arr.length = n`.

**Немутирующие методы** возвращают **новый** массив: `filter`, `map`, `slice`, `concat`, `toSorted`, `toReversed`, `toSpliced`. Если положить результат обратно в `ref`, обновится всё; если просто вызвать и никуда не присвоить — ничего не произойдёт.

```ts
const items = ref<Item[]>([])

// ✅ мутация: точечное обновление, список сохраняет identity
items.value.push(newItem)

// ✅ замена: новый массив, старый отпускается GC
items.value = items.value.filter((i) => i.id !== removedId)

// ❌ результат потерян — ни мутации, ни замены
items.value.map((i) => ({ ...i, seen: true }))
```

Для больших массивов (десятки тысяч объектов) мутация одного элемента дешевле замены всего массива: замена инвалидирует все зависимости, которые читали массив, и запускает полный обход списка.

## Фильтрация и сортировка через computed

Держите источник истины неизменным, а производные списки считайте в `computed`. Это кешируется, не мутирует оригинал и не требует watch-синхронизации.

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'

interface Task {
  id: number
  title: string
  done: boolean
}

const tasks = ref<Task[]>([])
const query = ref('')
const hideDone = ref(false)

const visibleTasks = computed(() => {
  const q = query.value.trim().toLowerCase()
  return tasks.value
    .filter((t) => (hideDone.value ? !t.done : true))
    .filter((t) => t.title.toLowerCase().includes(q))
    .sort((a, b) => Number(a.done) - Number(b.done))
})
</script>

<template>
  <input v-model="query" placeholder="Поиск" />
  <label><input type="checkbox" v-model="hideDone" /> скрыть выполненные</label>

  <ul>
    <li v-for="task in visibleTasks" :key="task.id">{{ task.title }}</li>
  </ul>
</template>
```

`sort` мутирует массив, поэтому вызывайте его только на свежей копии (`filter` уже вернул новую) или используйте `toSorted`.

## Большие списки

`v-for` рендерит **все** элементы. Тысяча строк — это тысяча VNode и DOM-узлов, даже если видно двадцать.

- **Виртуальный скроллинг** рендерит только видимое окно: [[Virtual Scrolling & Large Lists]].
- **Стабильный `key`** обязателен: при скролле и вставках keyed-diff дешевле in-place patch.
- **`v-memo`** пропускает повторный рендер поддерева, если зависимости не изменились: [[v-once & v-memo]].
- **`shallowRef`** для больших массивов, если заменяете массив целиком, а не мутируете элементы: [[ref & shallowRef]].
- **Не создавайте объекты в шаблоне**: `:style="{ color: '#000' }"` и `:class="[...]"` внутри `v-for` создают новый объект на каждом рендере каждой строки — выносите в константу или `computed`.
- **Не вешайте тяжёлые вычисления на элемент**: `items.filter(...)` внутри шаблона пересчитывается на каждый рендер.

## Связанное

[[Conditional Rendering]] · [[Virtual Scrolling & Large Lists]] · [[v-once & v-memo]] · [[ref & shallowRef]] · [[Reactivity in Depth]]
