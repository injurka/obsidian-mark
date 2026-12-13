---
type: note
tags:
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Virtual Scrolling & Large Lists

> [!info] Актуально на декабрь 2026: Vue 3.5.47, `@tanstack/vue-virtual` 3.13.x, `vue-virtual-scroller` 3.0.5.

`v-for` на 10 000 строк создаёт десятки тысяч DOM-узлов, и браузер тратит время не на Vue, а на style/layout/paint и память под каждый узел. Виртуализация оставляет в DOM только те строки, которые видны (плюс небольшой запас), а общую высоту списка имитирует спейсером. Пользователь скроллит нативно, но рендерится 20–40 элементов вместо 10 000.

## Почему 10k узлов — это плохо

| Что происходит | Последствие |
|---|---|
| Создание 10 000 строк × 5–10 узлов | 50 000–100 000 DOM-узлов, долгий первый рендер |
| Каждый узел хранит стили, layout-данные, listeners | Заметный рост памяти: DOM-узлы, стили, обработчики |
| Любой reflow пересчитывает геометрию всего списка | Jank при скролле и ресайзе |
| Vue создаёт VNode и патчит список | Даже с `key` diff проходит по всем строкам |
| Скринридер и поиск по странице захлёбываются | Плохой a11y и UX |

Порог «начинать виртуализировать» зависит от сложности строки: 200 простых строк — нормально, 200 строк с вложенными компонентами и графиками — уже повод. Официальная документация Vue рекомендует виртуализацию для больших списков, а `v-memo` — лишь как микрооптимизацию для `v-for` длиной больше 1000.

## Как устроена виртуализация

1. Контейнер с фиксированной высотой и `overflow-y: auto`.
2. Внутри — спейсер высотой `totalSize` (сумма всех строк).
3. Видимые элементы позиционируются абсолютно через `transform: translateY(start)`.
4. На scroll пересчитывается диапазон `[startIndex, endIndex]` и перерисовывается.

```text
┌─ viewport (scrollTop = 4400) ──────────────┐
│  spacer height = 440000px                  │
│    ┌ row 100  translateY(4400px)          │
│    ├ row 101  translateY(4444px)          │
│    └ row 102  translateY(4488px)          │
└────────────────────────────────────────────┘
```

Браузер по-прежнему считает спейсер высотой 440 000 px, но реальных узлов — только окно.

Схема: данные остаются длинными, а DOM — коротким: спейсер держит высоту, окно пересчитывается на каждом scroll.

```mermaid
flowchart TD
    A["v-for на 10 000 строк"] --> B{"Больше 200 сложных строк?"}
    B -- "нет" --> C["Обычный рендер или content-visibility"]
    B -- "да" --> D["Контейнер: фиксированная высота и overflow-y auto"]
    D --> E["Спейсер высотой totalSize"]
    E --> F["scrollTop задаёт видимое окно"]
    F --> G["Диапазон индексов плюс overscan"]
    G --> H["В DOM только 20-40 строк"]
    H --> I["transform: translateY(start)"]
    I --> J["Новый scroll пересчитывает окно"]
    J --> F
```

## @tanstack/vue-virtual

Headless-библиотека: даёт геометрию и индексы, разметку и стили пишешь сам. Хорошо ложится на таблицы, гриды, горизонтальные списки и динамическую высоту.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useVirtualizer } from '@tanstack/vue-virtual'

interface Row {
  id: number
  title: string
  subtitle: string
}

const props = defineProps<{ rows: Row[] }>()

const scrollRef = ref<HTMLElement | null>(null)

const virtualizer = useVirtualizer(computed(() => ({
  count: props.rows.length,
  getScrollElement: () => scrollRef.value,
  estimateSize: () => 44,
  overscan: 8,
  getItemKey: (index: number) => props.rows[index]?.id ?? index,
})))
</script>

<template>
  <div
    ref="scrollRef"
    class="viewport"
    role="list"
    :aria-label="`Список, ${props.rows.length} элементов`"
  >
    <div class="spacer" :style="{ height: `${virtualizer.getTotalSize()}px` }">
      <div
        v-for="item in virtualizer.getVirtualItems()"
        :key="item.key"
        class="row"
        role="listitem"
        :aria-setsize="props.rows.length"
        :aria-posinset="item.index + 1"
        :style="{ transform: `translateY(${item.start}px)` }"
      >
        <strong>{{ props.rows[item.index].title }}</strong>
        <span>{{ props.rows[item.index].subtitle }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.viewport {
  height: 480px;
  overflow-y: auto;
  contain: layout paint;
}
.spacer {
  position: relative;
  width: 100%;
}
.row {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 44px;
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
```

Ключевые параметры:

- `count` — общее число элементов, не длина отрендеренного массива.
- `estimateSize` — ожидаемая высота; для фиксированных строк верни константу.
- `overscan` — сколько элементов рендерить за пределами вьюпорта; больше — плавнее, но дороже.
- `getItemKey` — стабильный ключ; без него при вставке в середину поедут состояния строк.
- `getTotalSize()` — высота спейсера.
- `getVirtualItems()` — `{ index, start, size, key }` для видимого окна.

### Динамическая высота

Если строки разной высоты, `estimateSize` даёт приближение, а реальную высоту измеряет `measureElement` через ResizeObserver:

```ts
const virtualizer = useVirtualizer(computed(() => ({
  count: props.rows.length,
  getScrollElement: () => scrollRef.value,
  estimateSize: (index: number) => props.rows[index]?.expanded ? 160 : 44,
  overscan: 6,
})))
```

```vue
<div
  v-for="item in virtualizer.getVirtualItems()"
  :key="item.key"
  :data-index="item.index"
  :ref="virtualizer.measureElement"
  :style="{ transform: `translateY(${item.start}px)` }"
>
```

`data-index` обязателен: по нему TanStack понимает, какому элементу принадлежит измеренная высота. После измерения виртуализатор корректирует `start` следующих строк и общую высоту.

## vue-virtual-scroller

Батарейки в комплекте: компоненты `RecycleScroller` (фиксированная высота, переиспользование инстансов) и `DynamicScroller` + `DynamicScrollerItem` (переменная высота).

```vue
<script setup lang="ts">
import { RecycleScroller } from 'vue-virtual-scroller'
import 'vue-virtual-scroller/dist/vue-virtual-scroller.css'

interface Row { id: number; title: string }
defineProps<{ rows: Row[] }>()
</script>

<template>
  <RecycleScroller
    class="scroller"
    :items="rows"
    :item-size="44"
    key-field="id"
    v-slot="{ item }"
  >
    <div class="row">{{ item.title }}</div>
  </RecycleScroller>
</template>

<style scoped>
.scroller {
  height: 480px;
}
.row {
  height: 44px;
  display: flex;
  align-items: center;
}
</style>
```

Для переменной высоты:

```vue
<script setup lang="ts">
import { DynamicScroller, DynamicScrollerItem } from 'vue-virtual-scroller'
import 'vue-virtual-scroller/dist/vue-virtual-scroller.css'

interface Row { id: number; title: string }
defineProps<{ rows: Row[] }>()
</script>

<template>
  <DynamicScroller :items="rows" :min-item-size="44" key-field="id" v-slot="{ item, index, active }">
    <DynamicScrollerItem :item="item" :index="index" :active="active" :size-dependencies="[item.title]">
      <div class="row">{{ item.title }}</div>
    </DynamicScrollerItem>
  </DynamicScroller>
</template>
```

`size-dependencies` сообщает, от чего зависит высота; при их изменении элемент переизмеряется.

## key и переиспользование

| Подход | Что происходит | Риск |
|---|---|---|
| `:key="item.id"` | Стабильная идентичность строки | Нет, если id действительно стабилен |
| `:key="index"` | При вставке/удалении строки переиспользуют чужое состояние | Ввод, чекбоксы, анимации «переезжают» |
| `RecycleScroller` без key | Инстанс переиспользуется для другого item | Локальный state строки остаётся от прошлого item |

В `RecycleScroller` компонент строки живёт дольше, чем item. Если внутри есть `ref` с текстом поиска или открытый попап, при прокрутке он «прилипнет» к другой строке. Лечится `:key` на содержимом слота или сбросом состояния по `watch(() => item.id)`.

## Доступность и скролл

- Контейнер должен оставаться нативным скроллом (`overflow-y: auto`), а не `overflow: hidden` с wheel-обработчиком: иначе ломаются клавиатура, тачпад и скроллбар.
- `role="list"` + `role="listitem"`, `aria-setsize` (общее число) и `aria-posinset` (позиция) дают скринридеру правильную картину, хотя в DOM только часть строк.
- Если сфокусированный элемент уезжает из окна, фокус теряется. Держи `overscan` с запасом или программно `scrollToIndex` при фокусе.
- Поиск по странице (Ctrl+F) не найдёт неотрендеренные строки. Для документов и SEO-контента виртуализация не подходит; для длинных статей используй `content-visibility: auto`.
- Восстанавливай `scrollTop` при возврате на страницу; для больших списков сохраняй индекс первого видимого элемента, а не пиксели.

## Когда виртуализация не нужна

- Меньше ~200 простых строк.
- Контент должен быть доступен поисковику и Ctrl+F целиком.
- Печать и экспорт: виртуализированный список напечатается частично.
- Строки с тяжёлой SEO-разметкой, которая важна для индексации.

В этих случаях помогут пагинация, «показать все», `content-visibility: auto` с `contain-intrinsic-size` — последний вариант не уменьшает число узлов, но откладывает их рендер и layout.

## Связанное

- [[List Rendering & key]]
- [[v-once & v-memo]]
- [[Optimizing Large Reactive Objects]]
- [[Accessibility (a11y) & vue-a11y]]
- [[Performance Optimization]]
