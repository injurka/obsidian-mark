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

# Picture similarity

Есть два холста размером 500 × 500 точек. Один хранит эталонный рисунок, второй — пользовательские штрихи. Хотим измерить среднее расхождение цветов в одинаковых позициях и сохранить оба изображения в PNG. По этой метрике можно заметить сдвиг или незакрашенную область. Распознавать форму символа независимо от масштаба она не умеет.

## Что означает число

Берём абсолютную разность по каждому из трёх каналов RGB, суммируем и делим на число каналов во всём изображении. Значение MAE лежит от 0 до 255. Ноль означает совпадение всех сравниваемых цветов. Альфа-канал можно пропустить, поскольку оба холста полностью закрашены непрозрачным белым фоном.

Схема сравнения с одинаковым размером буферов

```mermaid
flowchart TD
  A["Эталон · чёрный квадрат на белом"] --> C["Два RGBA-буфера"]
  B["Штрихи на непрозрачном белом"] --> C
  C --> D["Абсолютная разность R, G и B"]
  D --> E["Сумма по всем пикселям"]
  E --> F["Деление на ширину × высоту × 3"]
  F --> G["MAE от 0 до 255"]
```

## Компонент без внешнего шрифта

Квадрат со стороной 100 px позволяет проверить результат вручную. Этот эталон одинаков на устройствах с разными шрифтами. Рисование подключено только к левому холсту.

```vue
<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'

const drawing = useTemplateRef<HTMLCanvasElement>('drawing')
const original = useTemplateRef<HTMLCanvasElement>('original')
const score = ref<number | null>(null)
const ready = ref(false)
const error = ref('')
let pen: CanvasRenderingContext2D | null = null
let reference: CanvasRenderingContext2D | null = null
let pointer: number | null = null
let previous = { x: 0, y: 0 }

function white(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
}

function clear() {
  pointer = null
  score.value = null
  if (pen) white(pen)
}

onMounted(() => {
  pen = drawing.value?.getContext('2d') ?? null
  reference = original.value?.getContext('2d') ?? null
  if (!pen || !reference) {
    error.value = 'Не удалось создать холст'
    return
  }
  clear()
  white(reference)
  reference.fillStyle = '#000'
  reference.fillRect(200, 200, 100, 100)
  pen.lineWidth = 20
  pen.lineCap = 'round'
  pen.strokeStyle = '#000'
  ready.value = true
})

function position(event: PointerEvent, canvas: HTMLCanvasElement) {
  const box = canvas.getBoundingClientRect()
  return {
    x: (event.clientX - box.left) * canvas.width / box.width,
    y: (event.clientY - box.top) * canvas.height / box.height
  }
}

function start(event: PointerEvent) {
  if (!pen || !ready.value || !event.isPrimary || event.button !== 0 || pointer !== null) return
  pointer = event.pointerId
  pen.canvas.setPointerCapture(pointer)
  previous = position(event, pen.canvas)
  score.value = null
  pen.fillStyle = '#000'
  pen.beginPath()
  pen.arc(previous.x, previous.y, pen.lineWidth / 2, 0, Math.PI * 2)
  pen.fill()
}

function draw(event: PointerEvent) {
  if (!pen || pointer !== event.pointerId) return
  const next = position(event, pen.canvas)
  pen.beginPath()
  pen.moveTo(previous.x, previous.y)
  pen.lineTo(next.x, next.y)
  pen.stroke()
  previous = next
  score.value = null
}

function end(event: PointerEvent) {
  if (event.pointerId === pointer) pointer = null
}

function compare() {
  if (!pen || !reference) return
  const { width, height } = pen.canvas
  const a = pen.getImageData(0, 0, width, height).data
  const b = reference.getImageData(0, 0, width, height).data
  let sum = 0
  for (let i = 0; i < a.length; i += 4) {
    for (let c = 0; c < 3; c++) sum += Math.abs(a[i + c] - b[i + c])
  }
  score.value = sum / (width * height * 3)
}

function download(canvas: HTMLCanvasElement | null, name: string) {
  if (!canvas) return
  canvas.toBlob(blob => {
    if (!blob) {
      error.value = 'Не удалось сохранить PNG'
      return
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }, 'image/png')
}
</script>

<template>
  <div class="pictures">
    <canvas ref="drawing" width="500" height="500" aria-label="Поле рисунка"
            @pointerdown="start" @pointermove="draw" @pointerup="end"
            @pointercancel="end" @lostpointercapture="end" />
    <canvas ref="original" width="500" height="500"
            aria-label="Эталон, чёрный квадрат в центре белого холста" />
  </div>
  <fieldset :disabled="!ready">
    <legend>Действия с рисунком</legend>
    <button type="button" @click="compare">Сравнить</button>
    <button type="button" @click="clear">Очистить</button>
    <button type="button" @click="download(drawing, 'drawing.png')">Скачать рисунок</button>
    <button type="button" @click="download(original, 'original.png')">Скачать эталон</button>
  </fieldset>
  <output aria-live="polite">{{ error || (score === null ? '' : 'MAE ' + score.toFixed(2)) }}</output>
</template>

<style scoped>
.pictures { display: flex; flex-wrap: wrap; gap: 1rem; padding: 2px; }
canvas { width: min(100%, 16rem); height: auto; outline: 1px solid #475569; }
canvas:first-child { touch-action: none; }
</style>
```

## Ожидаемые результаты

| Условие | MAE | Причина |
| --- | ---: | --- |
| Белый холст и эталон | 10,20 | Чёрный квадрат занимает 4% площади, разность на нём равна 255 |
| Две одинаковые непрозрачные копии | 0 | Нет различий ни по одному каналу |
| Сплошной чёрный и сплошной белый | 255 | Максимальная разность в каждом канале |

После очистки и повторного сравнения ожидается `MAE 10.20`. Один `clearRect` оставил бы прозрачный чёрный фон в буфере, и пропуск альфа-канала исказил бы результат. При отображении холста шириной 250 CSS px касание в центре должно попасть в точку 250 × 250 внутреннего изображения. Поэтому вычисление позиции использует отношение размеров буфера к видимому прямоугольнику.

## Где заканчивается применимость

Большой одинаковый фон уменьшает среднюю ошибку. Пустое поле при маленьком эталоне может дать низкую MAE. Для оценки сходства штрихов сначала выделите область рисунка, приведите масштаб и положение к общему виду и отдельно обработайте пустой ввод. При замене квадрата на символ «你» дождитесь загрузки нужного шрифта через `document.fonts.load` перед `fillText` и проверьте наличие глифа. Для произвольных изображений согласуйте разрешение, фон и разрешение браузера на чтение пикселей с других источников.

## Если в проекте уже есть TensorFlow.js

При установленном `@tensorflow/tfjs` такое же вычисление для двух непрозрачных холстов одинакового размера можно вынести в функцию. Повторный `resizeBilinear` до тех же размеров избыточен. Внутри `tf.tidy` оставляем синхронное построение вычислений. Возвращённый скаляр живёт до завершения чтения, поэтому освобождаем его отдельно даже при ошибке.

```ts
import * as tf from '@tensorflow/tfjs'

async function meanDifference(a: HTMLCanvasElement, b: HTMLCanvasElement) {
  if (a.width !== b.width || a.height !== b.height) throw new RangeError('Размеры не совпадают')
  const result = tf.tidy(() => {
    const x = tf.browser.fromPixels(a, 3).toFloat()
    const y = tf.browser.fromPixels(b, 3).toFloat()
    return x.sub(y).abs().mean()
  })
  try {
    return (await result.data())[0]
  } finally {
    result.dispose()
  }
}
```

Для повторных сравнений после начального прогрева отслеживайте `tf.memory().numTensors`. Число живых тензоров не должно расти на каждом нажатии. У основного варианта чтение двух буферов и обход пикселей выполняются на главном потоке по кнопке. Для большого разрешения измерьте длительность операции перед запуском на каждом кадре.

## Связанное

- [[Template Refs]]
- [[Composables (Vue Custom)]]
- [[Components (Vue)]]
