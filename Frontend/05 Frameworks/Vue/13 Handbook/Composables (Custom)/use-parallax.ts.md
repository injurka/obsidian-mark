---
type: note
tags:
  - vue/handbook
  - vue/handbook/composables
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Параллакс фотографии при прокрутке страницы

Фотография товара сдвигается на несколько пикселей относительно неподвижной рамки. Заголовок и кнопки не перемещаются. Если пользователь предпочитает уменьшенное движение, изображение остаётся по центру даже при дальнейшей прокрутке.

## Файл use-parallax.ts

Здесь реализован собственный composable на Vue и браузерных API. Он измеряет положение контейнера при прокрутке окна. Наклон карточки по координатам указателя или датчикам устройства — отдельное поведение.

```ts
import { onMounted, onUnmounted, ref, type Ref } from 'vue'

export function useParallax(container: Ref<HTMLElement | null>) {
  const offset = ref(0)
  let dispose: (() => void) | undefined

  onMounted(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame: number | null = null

    function measure() {
      frame = null
      const el = container.value
      if (!el || reduced.matches) {
        offset.value = 0
        return
      }
      const { top, height } = el.getBoundingClientRect()
      const delta = window.innerHeight / 2 - (top + height / 2)
      offset.value = Math.max(-12, Math.min(12, delta * 0.05))
    }

    function schedule() {
      if (frame === null) frame = window.requestAnimationFrame(measure)
    }

    function reset() {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== null) window.cancelAnimationFrame(frame)
      frame = null
      offset.value = 0
    }

    function configure() {
      reset()
      if (reduced.matches) return
      window.addEventListener('scroll', schedule, { passive: true })
      window.addEventListener('resize', schedule)
      schedule()
    }

    reduced.addEventListener('change', configure)
    configure()
    dispose = () => {
      reduced.removeEventListener('change', configure)
      reset()
    }
  })

  onUnmounted(() => dispose?.())
  return { offset }
}
```

## Подключение в карточке

Положи фотографию `bag.jpg` в публичный каталог проекта. Пример использует обычный CSS. Замеряется неподвижный `article`, а преобразование применяется только к вложенной фотографии.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useParallax } from './use-parallax'

const container = ref<HTMLElement | null>(null)
const { offset } = useParallax(container)
</script>

<template>
  <article ref="container">
    <div class="photo">
      <img src="/bag.jpg" alt="Рюкзак с боковым карманом"
           :style="{ transform: 'translateY(' + offset + 'px)' }">
    </div>
    <h2>Городской рюкзак</h2>
  </article>
</template>

<style scoped>
.photo { height: 240px; overflow: hidden; }
.photo img {
  display: block;
  width: 100%;
  height: 264px;
  margin-top: -12px;
  object-fit: cover;
}
</style>
```

При совпадении центров карточки и окна смещение равно нулю. На 100 px выше центра фотография сдвинется на 5 px вниз. При разнице 240 px будет достигнут предел 12 px. Изображение выше рамки на 24 px, поэтому по 12 px с каждого края скрыты в начальном положении.

## Когда добавляются и снимаются слушатели

Первый HTML содержит нулевое смещение. Чтение `window` и измерение прямоугольника происходят после `onMounted`. Если до выполнения запланированного кадра пришло несколько событий, повторный запрос кадра не создаётся.

При изменении настройки движения `configure` сначала снимает прежние слушатели прокрутки и изменения размера и отменяет ожидающий кадр. Пока активен режим `reduce`, остаётся подписка на саму настройку. При размонтировании снимается и она.

## Проверка и ограничения

На длинной странице прокрути карточку сверху вниз и сравни `transform` в инспекторе. Затем включи эмуляцию `prefers-reduced-motion: reduce`. Смещение должно вернуться к нулю без перезагрузки. Удали карточку до следующего кадра. Обновлений от её слушателей больше быть не должно.

Пример рассчитан на прокрутку окна. Если прокручивается вложенная панель, слушать нужно её и измерять центр относительно неё. При `KeepAlive` деактивация не равна размонтированию. Для такой страницы дополнительно приостанавливай эффект при деактивации и восстанавливай при активации.

[[Composition API Hooks]] · [[Server-Side Lifecycle (SSR)]] · [[Composables (Vue Custom)]] · [MDN · matchMedia](https://developer.mozilla.org/en-US/docs/Web/API/Window/matchMedia) · [Отмена кадра](https://developer.mozilla.org/en-US/docs/Web/API/Window/cancelAnimationFrame)
