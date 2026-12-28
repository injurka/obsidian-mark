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

# TextArea CustomScroll

В заметке есть многострочный комментарий. Хотим видеть, какая доля текста помещается в поле, и прокручивать содержимое перетаскиванием ползунка. Само поле остаётся обычным `textarea` с клавиатурной прокруткой, выделением текста и перемещением каретки.

## Почему ползунок прыгает при захвате

У текста и ползунка разные интервалы движения. Поле можно прокрутить на `scrollHeight − clientHeight`, ползунок — на высоту дорожки за вычетом его собственной высоты. Высоту ползунка ограничиваем снизу, чтобы его было удобно захватить. Для перетаскивания сохраняем начальную позицию текста и изменение указателя. Если вычислять позицию напрямую из абсолютной координаты мыши, ползунок перескочит верхним краем к пальцу.

Схема связи положения текста и дополнительной дорожки

```mermaid
flowchart LR
  A["Ввод, изменение размеров или прокрутка"] --> B["Размеры поля и дорожки"]
  B --> C{"Есть переполнение?"}
  C -->|Нет| D["Скрыть ползунок"]
  C -->|Да| E["Видимая доля и доступный ход"]
  E --> F["Высота и положение ползунка"]
  G["Изменение Y от начала жеста"] --> H["Прокрутить поле на долю диапазона"]
  H --> A
```

## Компонент

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'

const text = ref('')
const area = useTemplateRef<HTMLTextAreaElement>('area')
const track = useTemplateRef<HTMLDivElement>('track')
const size = ref(0)
const offset = ref(0)
let observer: ResizeObserver | undefined
let gesture: { id: number; y: number; top: number; scale: number } | null = null

function measure() {
  const input = area.value
  const height = track.value?.clientHeight ?? 0
  if (!input) return
  const range = input.scrollHeight - input.clientHeight
  const thumb = Math.max(24, height * input.clientHeight / Math.max(1, input.scrollHeight))
  if (range <= 0 || thumb >= height) {
    size.value = 0
    offset.value = 0
    gesture = null
    return
  }
  size.value = thumb
  const ratio = Math.max(0, Math.min(1, input.scrollTop / range))
  offset.value = (height - thumb) * ratio
}

function start(event: PointerEvent) {
  const input = area.value
  const travel = (track.value?.clientHeight ?? 0) - size.value
  if (!input || !size.value || travel <= 0 || gesture || !event.isPrimary || event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  gesture = { id: event.pointerId, y: event.clientY, top: input.scrollTop,
    scale: (input.scrollHeight - input.clientHeight) / travel }
}

function move(event: PointerEvent) {
  if (gesture?.id !== event.pointerId || !area.value) return
  area.value.scrollTop = gesture.top + (event.clientY - gesture.y) * gesture.scale
}

function finish(event: PointerEvent) {
  if (gesture?.id === event.pointerId) gesture = null
}

function refresh() {
  gesture = null
  measure()
}

watch(text, refresh, { flush: 'post' })
onMounted(() => {
  observer = new ResizeObserver(refresh)
  if (area.value) observer.observe(area.value)
  if (track.value) observer.observe(track.value)
  measure()
})
onUnmounted(() => {
  observer?.disconnect()
  gesture = null
})
</script>

<template>
  <div class="editor">
    <textarea ref="area" v-model="text" aria-label="Комментарий"
              :class="{ custom: size > 0 }" @scroll="measure" />
    <div ref="track" class="track" aria-hidden="true">
      <div v-if="size" class="thumb"
           :style="{ height: size + 'px', transform: 'translateY(' + offset + 'px)' }"
           @pointerdown.prevent="start" @pointermove="move" @pointerup="finish"
           @pointercancel="finish" @lostpointercapture="finish" />
    </div>
  </div>
</template>

<style scoped>
.editor { position: relative; width: min(100%, 24rem); height: 12rem; }
textarea {
  display: block;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: .5rem 2rem .5rem .5rem;
  line-height: 1.5;
  resize: none;
  overflow-y: auto;
  scrollbar-gutter: auto;
}
.track { position: absolute; inset: 3px 3px 3px auto; width: 24px; pointer-events: none; }
.thumb { position: absolute; inset: 0 0 auto; touch-action: none; cursor: grab; pointer-events: auto; }
.thumb::before {
  content: "";
  position: absolute;
  inset: 0 8px;
  background: #475569;
  border-radius: 4px;
}
.thumb:active { cursor: grabbing; }
@media (forced-colors: none) {
  textarea.custom { scrollbar-width: none; }
  textarea.custom::-webkit-scrollbar { display: none; }
}
@media (forced-colors: active) {
  .track { display: none; }
}
</style>
```

## Численный пример

Пусть `clientHeight = 200`, `scrollHeight = 800`, а дорожка имеет высоту 180 px. Высота ползунка равна 45 px. Доступный ход составляет 135 px при диапазоне текста 600 px. В середине текста, при `scrollTop = 300`, смещение составит 67,5 px. Если захватить ползунок за середину и сдвинуть вниз на 13,5 px, поле прокрутится ещё на 60 px. На нижней границе ползунок упрётся в конец дорожки.

## Проверка и ограничения

Вставьте длинный текст без прокрутки. Наблюдатель с `flush: 'post'` измерит размеры после обновления DOM. Измените ширину поля и проверьте переносы. Затем очистите текст — ползунок должен исчезнуть. После размонтирования `ResizeObserver` отключается, обработчики указателя принадлежат элементу.

Проверьте Page Down и перемещение каретки до конца. Дорожка дублирует нативную прокрутку и не добавляет отдельной остановки Tab. В режиме принудительных цветов используется системный ползунок. Загрузка другого шрифта может изменить высоту содержимого без изменения внешнего размера поля. В этом случае повторите `refresh` после готовности шрифта. Если требуется только цвет или ширина системной полосы, достаточно нативных CSS-свойств.

## Связанное

- [[Template Refs]]
- [[Form Input Bindings & v-model]]
- [[Composables (Vue Custom)]]
