---
type: note
tags:
  - vue/handbook
  - vue/handbook/snippets
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Carousel

Карусель показывает одну обложку за раз. Кнопки переключают индекс на единицу, а перетаскивание может пройти сразу несколько слайдов. На узком экране ширина карточки меняется. Если записать шаг как постоянные 270 px, после нескольких переходов видимый край начнёт смещаться.

## Откуда берётся смещение

Трек занимает ширину окна, каждый слайд получает `flex: 0 0 100%` без зазора. Поэтому шаг равен ширине окна. `ResizeObserver` обновляет её после изменения размера. Обводка включена в размеры карточки через `box-sizing: border-box`.

Схема переключения между соседними обложками

```mermaid
flowchart TD
  A["Начало жеста · начальный X"] --> B["Смещение указателя в px"]
  B --> C["Предварительный сдвиг трека"]
  C --> D{"Как закончился жест?"}
  D -->|Отмена| E["Сохранить индекс"]
  D -->|Отпускание| F["Округлить число шагов и ограничить индекс"]
  G["Кнопка"] --> F
  E --> H["Обнулить смещение жеста"]
  F --> H
  H --> I["computed · итоговый translateX"]
```

## Компонент

```vue
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'

const items = ['Атлас', 'Букварь', 'Справочник', 'Словарь', 'Каталог']
const viewport = useTemplateRef<HTMLDivElement>('viewport')
const index = ref(0)
const width = ref(0)
const drag = ref(0)
const active = ref<number | null>(null)
const last = items.length - 1
let startX = 0
let observer: ResizeObserver | undefined

const offset = computed(() => {
  const x = -index.value * width.value + drag.value
  return Math.max(-last * width.value, Math.min(0, x))
})

function go(step: number) {
  index.value = Math.max(0, Math.min(last, index.value + step))
}

function start(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || !width.value || active.value !== null) return
  viewport.value?.setPointerCapture(event.pointerId)
  active.value = event.pointerId
  startX = event.clientX
}

function move(event: PointerEvent) {
  if (active.value === event.pointerId) drag.value = event.clientX - startX
}

function cancel() {
  const id = active.value
  active.value = null
  drag.value = 0
  if (id !== null && viewport.value?.hasPointerCapture(id)) {
    viewport.value.releasePointerCapture(id)
  }
}

function finish(event: PointerEvent, commit: boolean) {
  if (active.value !== event.pointerId) return
  if (commit && width.value > 0) {
    const delta = event.clientX - startX
    go(-Math.sign(delta) * Math.round(Math.abs(delta) / width.value))
  }
  cancel()
}

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const next = entry.contentRect.width
    if (next !== width.value) cancel()
    width.value = next
  })
  if (viewport.value) observer.observe(viewport.value)
})
onUnmounted(() => observer?.disconnect())
</script>

<template>
  <section aria-label="Обложки книг">
    <button type="button" :disabled="index === 0 || active !== null"
            @click="go(-1)">Назад</button>
    <button type="button" :disabled="index === last || active !== null"
            @click="go(1)">Дальше</button>
    <p aria-live="polite">{{ index + 1 }} из {{ items.length }} · {{ items[index] }}</p>
    <div ref="viewport" class="window"
         @pointerdown="start" @pointermove="move"
         @pointerup="finish($event, true)" @pointercancel="finish($event, false)"
         @lostpointercapture="finish($event, false)">
      <div class="track" :class="{ moving: active !== null }"
           :style="{ transform: 'translateX(' + offset + 'px)' }">
        <div v-for="(item, i) in items" :key="item"
             class="slide" :aria-hidden="i !== index">{{ item }}</div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.window { max-width: 24rem; overflow: hidden; touch-action: pan-y pinch-zoom; user-select: none; }
.track { display: flex; }
.slide {
  box-sizing: border-box;
  flex: 0 0 100%;
  min-width: 0;
  display: grid;
  place-items: center;
  height: 10rem;
  border: 1px solid #64748b;
  border-radius: 1rem;
}
@media (prefers-reduced-motion: no-preference) {
  .track:not(.moving) { transition: transform .2s ease-out; }
}
</style>
```

## Как проверить результат

| Действие при ширине 320 px | Ожидаемое состояние |
| --- | --- |
| Перетащить влево на 159 px от первой обложки | Возврат на «Атлас» |
| Перетащить влево на 160 px | «Букварь», смещение −320 px |
| На втором слайде уменьшить ширину до 280 px | Тот же «Букварь», смещение −280 px |
| Потянуть за последнюю обложку влево | Последний индекс и отключённая кнопка «Дальше» |
| Отменить жест или изменить размер во время перетаскивания | Выбранный индекс сохранён |

Захват указателя позволяет завершить жест за пределами блока. При вертикальной прокрутке браузер может прислать `pointercancel`. Отменённый жест не меняет слайд. По клавиатуре доступны кнопки, а текстовый статус меняется только при смене индекса.

Здесь массив непустой и постоянный. Для динамического списка сохраняйте выбранный идентификатор при перестановке, определите пустое состояние и проверяйте границы после удаления. Если внутри слайда будут ссылки или поля, исключите неактивные слайды из порядка фокуса, например через `inert`. Для карточек разной ширины или зазоров понадобятся реальные позиции слайдов.

## Связанное

- [[Template Refs]]
- [[computed]]
- [[List Rendering & key]]
- [[Transitions & TransitionGroup]]
