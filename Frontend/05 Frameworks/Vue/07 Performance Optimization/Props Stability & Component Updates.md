---
type: note
tags:
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Props Stability & Component Updates

> [!info] Актуально на декабрь 2026: Vue 3.5.47. Поведение проверки props не менялось; в Vue 3.6 RC меняется только ядро реактивности (alien-signals), семантика обновлений та же.

Дочерний компонент обновляется, когда родитель перерендерился и хотя бы один переданный prop изменился по ссылке или значению либо изменились переданные слоты. Vue не делает глубокого сравнения props и не мемоизирует компоненты автоматически. Поэтому инлайн-объект, массив или колбэк в шаблоне — это новый prop на каждом рендере и гарантированный ререндер ребёнка, даже если содержимое не изменилось.

## Как Vue решает, обновлять ли ребёнка

Упрощённо проверка выглядит так:

```ts
// псевдокод shouldUpdateComponent
if (Object.keys(nextProps).length !== Object.keys(prevProps).length) return true
for (const key in nextProps) {
  if (nextProps[key] !== prevProps[key]) return true
}
return false
```

Сравнение поверхностное (`Object.is`). Если родитель передал те же примитивы — ребёнок не обновится. Если передал новый объект с теми же полями — обновится, потому что ссылка другая.

| Что передали | Ссылка меняется? | Ребёнок обновится? |
|---|---|---|
| `:count="count"` (число) | Только при изменении значения | Только при изменении |
| `:user="user"` (объект из `ref`) | Нет, пока не заменили объект | При замене или мутации полей, которые читает ребёнок |
| `:config="{ dense: true }"` | Да, каждый рендер | Всегда |
| `:items="items.filter(...)"` | Да, каждый рендер | Всегда |
| `@select="() => select(id)"` | Да, каждый рендер | Всегда |

Схема: путь от события до решения обновлять ребёнка — сравнение props по ссылке решает, будет ли вызван его `render`.

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant P as Родитель
    participant S as Планировщик
    participant T as Патчер
    participant C as Ребёнок
    U->>P: событие меняет activeId
    P->>S: trigger рендер-эффекта
    S->>P: flushJobs вызывает render
    P->>T: новый VNode с набором props
    T->>T: shouldUpdateComponent сравнивает props
    alt хотя бы один prop изменился
        T->>C: render и patch
        C-->>T: обновлённый DOM
    else все props равны по Object.is
        T-->>P: ребёнок не обновляется
    end
```

## Главный пример: active-id вместо active

❌ Классическая ошибка из документации Vue:

```vue
<ListItem
  v-for="item in items"
  :key="item.id"
  :id="item.id"
  :active-id="activeId"
/>
```

Когда пользователь выбирает другой элемент, меняется `activeId`. Он передан **каждой** строке, поэтому обновляются все `ListItem`, хотя подсветка изменилась только у двух.

✅ Перенеси вычисление в родителя и передавай булево значение:

```vue
<ListItem
  v-for="item in items"
  :key="item.id"
  :id="item.id"
  :active="item.id === activeId"
/>
```

Теперь при смене `activeId` prop `active` меняется только у старой и новой выбранной строки. Остальные получают `false`/`false` и не обновляются. Это не микротрюк: в списке на 1000 строк экономия — 998 рендеров на каждый клик.

## Ссылочная идентичность

### Объекты и массивы

```vue
<!-- ❌ новый объект и новый массив на каждом рендере -->
<Chart :options="{ animate: true, theme }" :series="points.map(toPoint)" />

<!-- ✅ стабильные ссылки -->
<Chart :options="chartOptions" :series="series" />
```

```ts
import { computed, ref } from 'vue'

const theme = ref<'light' | 'dark'>('light')
const points = ref<Point[]>([])

// объект создаётся заново только при смене theme
const chartOptions = computed(() => ({ animate: true, theme: theme.value }))
const series = computed(() => points.value.map(toPoint))
```

Важно: `computed` кэширует результат, но при пересчёте, если возвращается новый объект, ссылка меняется. В Vue 3.4+ computed не триггерит эффекты, если значение не изменилось по `Object.is`; для объектов это не помогает — новый объект всегда «изменился». Если вычисление дорогое, а результат структурно тот же, верни старый объект:

```ts
const chartOptions = computed((oldValue) => {
  const next = { animate: true, theme: theme.value }
  if (oldValue && oldValue.theme === next.theme && oldValue.animate === next.animate) {
    return oldValue
  }
  return next
})
```

Главное — сначала выполнить всё вычисление, чтобы зависимости собрались одинаково, и только потом сравнивать.

### Колбэки

```vue
<!-- ❌ новая функция для каждой строки на каждом рендере -->
<Row v-for="row in rows" :key="row.id" :row="row" @select="() => select(row.id)" />

<!-- ✅ стабильный обработчик + данные отдельно -->
<Row v-for="row in rows" :key="row.id" :row="row" @select="select" />
```

```ts
function select(id: number) {
  selectedId.value = id
}
```

Ребёнок вызывает `emit('select', row.id)`. Если нужен именно `row`, передавай `row` как prop и не создавай замыкание в шаблоне. Инлайн-обработчик `@click="select(row.id)"` внутри шаблона ребёнка компилятор кэширует, но обработчик, переданный как **prop** из родителя, кэшируется только если он не зависит от переменной `v-for`.

### Даты, классы, внешние инстансы

```ts
// ❌ новый Date на каждом рендере
const formatted = computed(() => new Date().toLocaleDateString())

// ✅ зависит от данных, а не от текущего времени
const formatted = computed(() => new Date(props.createdAt).toLocaleDateString())
```

Экземпляры Chart.js, редакторов, карт и других внешних библиотек вообще не должны становиться реактивными: оборачивай их в `shallowRef` или `markRaw` (см. [[Optimizing Large Reactive Objects]]).

## defineProps и readonly

`defineProps` возвращает объект, доступный только для чтения на верхнем уровне. Попытка `props.value = ...` в dev даст предупреждение, но это **не** стабилизирует ссылку: если родитель передал новый объект, ребёнок всё равно увидит новый prop.

```ts
const props = defineProps<{
  rows: Row[]
  selectedId: number | null
}>()

// ❌ не поможет: это тот же новый массив от родителя
// props.rows = [...props.rows]
```

`readonly(props)` не нужен: props уже readonly. Вложенные объекты технически мутабельны, но менять их — нарушение one-way data flow и невидимый для родителя источник багов. Если ребёнку нужна производная структура — сделай `computed`, а не мутируй prop.

Реактивный деструктуринг props (stable с 3.5) удобен, но не влияет на идентичность: `const { rows } = defineProps<...>()` компилятор превращает в геттеры к `props`, а не в копию.

## shallowRef для тяжёлых данных

Если родитель держит большой массив, который меняется целиком (ответ API, снапшот), глубокий `ref`/`reactive` не нужен:

```ts
import { shallowRef } from 'vue'

interface Row { id: number; title: string }

const rows = shallowRef<Row[]>([])

async function load() {
  const data = await fetchRows()
  rows.value = data          // ✅ замена корня триггерит обновление
  // rows.value.push(...)     ❌ не триггерит
}
```

В шаблоне `:rows="rows"` разворачивается в массив; пока ссылка не заменилась, prop стабилен. Ребёнок не будет обновляться от мутаций внутри массива — это то, что нужно для иммутабельных данных. Если ребёнок должен реагировать на отдельные поля, передавай их отдельными примитивными props или используй `reactive` осознанно.

## Как поймать «почему обновился»

В dev-режиме Vue отдаёт отладочные хуки рендер-эффекта:

```vue
<script setup lang="ts">
import { onRenderTrack, onRenderTriggered } from 'vue'

onRenderTriggered((event) => {
  console.log(
    '[render trigger]',
    event.type,        // 'set' | 'add' | 'delete' | 'clear'
    event.key,         // какое свойство изменилось
    event.oldValue,
    event.newValue,
  )
})

onRenderTrack((event) => {
  // какие зависимости собрал рендер
  console.log('[render track]', event.type, event.key)
})
</script>
```

Хуки работают только в dev и только для текущего компонента. Если непонятно, кто виноват, оберни подозрительного ребёнка и сравни список `key` в логах до/после действия. Дополнительно Vue DevTools → Timeline показывает длительность рендера, а Graph — реактивные зависимости выбранного компонента.

Для проверки props вручную можно временно добавить:

```ts
import { onUpdated } from 'vue'

onUpdated(() => {
  console.log('updated with props:', JSON.stringify(props))
})
```

Но это шумно; предпочитай `onRenderTriggered`.

## Чек-лист стабильности

- [ ] В горячих списках передаются примитивы (`active`, `selected`), а не общий `activeId`.
- [ ] Ни один объект/массив не создаётся литералом прямо в шаблоне.
- [ ] Колбэки — именованные функции или методы, а не стрелки в props.
- [ ] `computed`, возвращающий объект, сравнивает старый результат, если это важно.
- [ ] Тяжёлые неизменяемые данные лежат в `shallowRef`, а не в глубоком `reactive`.
- [ ] `defineProps` не мутируется; производные значения — через `computed`.
- [ ] После правки проверено Timeline: число обновлений ребёнка уменьшилось.

## Связанное

- [[Props & One-Way Data Flow]]
- [[computed]]
- [[ref & shallowRef]]
- [[Optimizing Large Reactive Objects]]
- [[Vue DevTools Profiler & Web Vitals]]
