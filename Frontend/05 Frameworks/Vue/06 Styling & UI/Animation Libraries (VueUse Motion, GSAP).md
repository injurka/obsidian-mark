---
type: note
tags:
  - vue/styling
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Animation Libraries (VueUse Motion, GSAP)

Когда CSS-переходов не хватает — нужны таймлайны, пружины, привязка к скроллу или прерываемые анимации — берут JS-библиотеку. В Vue три рабочих варианта: `@vueuse/motion` (декларативные варианты в шаблоне), GSAP (промышленные таймлайны и ScrollTrigger), Motion (`motion-v`, современный WAAPI-движок). Нативный Web Animations API закрывает простые случаи без зависимостей.

> [!info] Актуально на декабрь 2026: `@vueuse/motion` 3.0.3 (март 2025), `gsap` 3.15.1, `motion-v` 2.14.0 / `motion` 15.0.2, Vue 3.5.47.

## Когда CSS достаточно

| Задача | Инструмент |
|---|---|
| Hover/focus-состояния, смена цвета | CSS `transition` |
| Появление/исчезновение элемента | `<Transition>` — см. [[Transitions & TransitionGroup]] |
| Повторяющаяся декоративная анимация | CSS `@keyframes` |
| Список с перемещением элементов | `<TransitionGroup>` + FLIP |
| Каскад из десятка элементов с задержками | JS (GSAP timeline) |
| Анимация по скроллу | JS (ScrollTrigger / `scroll()` из Motion) |
| Пружинная физика, прерывание на полпути, анимация SVG-пути | JS (spring, GSAP, Motion) |

Правило: если анимация описывается двумя состояниями и временем — CSS. Если нужны условия, последовательности, зависимости от данных или скролла — JS.

Схема: выбор инструмента по типу анимации — от CSS-переходов до GSAP с ScrollTrigger и голого Web Animations API.

```mermaid
flowchart LR
  Q{"Что анимировать?"} --> A["Два состояния и время"]
  A --> A1["CSS transition или Transition"]
  Q --> B["Список с перемещением"]
  B --> B1["TransitionGroup и FLIP"]
  Q --> C["Варианты в шаблоне"]
  C --> C1["@vueuse/motion, v-motion"]
  Q --> D["Таймлайн, скролл, SVG"]
  D --> D1["GSAP и ScrollTrigger"]
  Q --> E["Пружины и прерывание"]
  E --> E1["motion-v или motion"]
  Q --> F["Один простой эффект"]
  F --> F1["el.animate(), WAAPI"]
```

## @vueuse/motion

Декларативный слой: варианты анимации пишутся прямо в шаблоне, без обёрток-компонентов. Построен на Popmotion, SSR-ready, ~20 КБ.

```bash
bun add @vueuse/motion
```

```ts
// main.ts
import { createApp } from 'vue'
import { MotionPlugin } from '@vueuse/motion'
import App from './App.vue'

createApp(App).use(MotionPlugin).mount('#app')
```

```vue
<template>
  <!-- появление при монтировании -->
  <div
    v-motion
    :initial="{ opacity: 0, y: 24 }"
    :enter="{ opacity: 1, y: 0, transition: { type: 'spring', stiffness: 120, delay: 100 } }"
  />
</template>
```

Пропсы-варианты директивы:

| Проп | Когда применяется |
|---|---|
| `initial` | базовое состояние до монтирования |
| `enter` | сразу после монтирования |
| `leave` | при уходе (нужен доступ к инстансу, см. ниже) |
| `visible` | каждый раз при попадании во вьюпорт |
| `visible-once` | один раз при попадании во вьюпорт |
| `hovered` | при наведении |
| `focused` | при фокусе |
| `tapped` | при клике/тапе |

Плюс сокращения `:delay` и `:duration` и собственные варианты через `:variants`:

```vue
<template>
  <button
    v-motion="'cta'"
    :initial="{ scale: 0.9, opacity: 0 }"
    :visible-once="{ scale: 1, opacity: 1 }"
    :hovered="{ scale: 1.04 }"
    :tapped="{ scale: 0.97 }"
    :variants="{ pulse: { scale: 1.1 } }"
    :delay="120"
    :duration="400"
  >
    Купить
  </button>
</template>
```

Доступ к контролам по имени:

```ts
import { useMotions } from '@vueuse/motion'

const { cta } = useMotions()
cta.variant.value = 'pulse' // переключить вариант вручную
```

Свои директивы задаются один раз при установке плагина (`directives: { 'pop-bottom': { initial, visible } }` → `v-motion-pop-bottom`).

Ограничения: пакет не обновлялся с марта 2025 (3.0.3) — API стабилен, но новых возможностей ждать не стоит; `leave` без ручной привязки к `<Transition>` не работает; для сложных таймлайнов инструмент слишком слабый.

## GSAP

Промышленный стандарт: таймлайны, точный контроль, плагины. С версии 3.13 (2025) все плагины, включая SplitText и ScrollTrigger, бесплатны для коммерческого использования.

```bash
bun add gsap
```

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from 'vue'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const root = useTemplateRef<HTMLElement>('root')
let ctx: gsap.Context | undefined

onMounted(() => {
  if (!root.value) return

  // context привязывает все твины к DOM-скоупу и позволяет снять их разом
  ctx = gsap.context(() => {
    const tl = gsap.timeline({ defaults: { duration: 0.5, ease: 'power2.out' } })

    tl.from('.hero__title', { y: 24, opacity: 0 })
      .from('.hero__subtitle', { y: 16, opacity: 0 }, '-=0.25')
      .from('.hero__cta', { y: 12, opacity: 0 }, '-=0.2')

    gsap.to('.progress', {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: '.hero',
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    })
  }, root.value)
})

onUnmounted(() => {
  ctx?.revert() // убивает твины и ScrollTrigger внутри контекста
})
</script>

<template>
  <section ref="root" class="hero">
    <h1 class="hero__title">Заголовок</h1>
    <p class="hero__subtitle">Подзаголовок</p>
    <button class="hero__cta">Начать</button>
    <div class="progress" style="transform: scaleX(0); transform-origin: left" />
  </section>
</template>
```

Что важно:

- `gsap.context(fn, scope)` — обязательный приём в компонентах: селекторы ищутся только внутри `scope`, а `ctx.revert()` снимает всё сразу.
- ScrollTrigger пересчитывает позиции при ресайзе и загрузке контента; после подгрузки изображений/шрифтов зовите `ScrollTrigger.refresh()`.
- `gsap.matchMedia()` позволяет включать и выключать анимации по медиазапросам, в том числе по `prefers-reduced-motion`.
- Таймлайн лучше строить от `from`, а не от `to`: конечное состояние остаётся в CSS, и при отключённом JS контент виден.

## Motion (`motion-v`) и Web Animations API

Motion — библиотека с гибридным движком: аппаратно ускоряемые свойства анимируются через WAAPI, остальное — на JS. Для Vue есть официальные биндинги `motion-v`.

```bash
bun add motion-v
```

```vue
<script setup lang="ts">
import { motion } from 'motion-v'
</script>

<template>
  <motion.div
    :initial="{ opacity: 0, y: 20 }"
    :animate="{ opacity: 1, y: 0 }"
    :exit="{ opacity: 0, y: -10 }"
    :transition="{ type: 'spring', stiffness: 200, damping: 24 }"
    :while-hover="{ scale: 1.02 }"
  >
    карточка
  </motion.div>
</template>
```

Императивный вариант без компонентов:

```ts
import { animate, stagger } from 'motion'

animate(
  '.list-item',
  { opacity: [0, 1], y: [12, 0] },
  { duration: 0.35, delay: stagger(0.05), easing: [0.16, 1, 0.3, 1] },
)
```

Motion One раньше был отдельным пакетом, сейчас его `animate()` живёт внутри `motion` — отдельно ставить не нужно.

### Нативный Web Animations API

```ts
const el = document.querySelector<HTMLElement>('.toast')
if (!el) return

const anim = el.animate(
  [
    { opacity: 0, transform: 'translateY(12px)' },
    { opacity: 1, transform: 'translateY(0)' },
  ],
  { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' },
)

await anim.finished
anim.cancel() // вернуть элемент в исходное состояние
```

Плюсы: ноль зависимостей, промис `finished`, отмена через `cancel()`, доступ к `el.getAnimations()`. Минусы: нет пружин, неудобные последовательности (только `delay`), нет привязки к скроллу, сложнее отлаживать.

## Производительность

- Анимируйте `transform` и `opacity`: они не вызывают layout и уходят на композитор.
- `filter: blur()`, `backdrop-filter`, `box-shadow` — дорогие при каждом кадре; для появления лучше `opacity` + `transform`.
- `width`, `height`, `top`, `left`, `margin` — layout на каждом кадре. Для «раскрытия» используйте `grid-template-rows: 0fr → 1fr` или FLIP (`scaleY` + коррекция), а не `height: auto`.
- `will-change: transform` вешайте только на время анимации и снимайте после: постоянный слой съедает память.
- Не читайте layout в цикле анимации (`offsetHeight` внутри `onUpdate`) — это layout thrashing; кэшируйте значения до старта.
- GSAP и Motion сами батчат записи в `requestAnimationFrame`; при ручной анимации используйте `rAF`, а не `setInterval`.

## Cleanup

| Инструмент | Как чистить |
|---|---|
| `@vueuse/motion` | директива снимает анимации при unmount сама |
| GSAP | `gsap.context()` → `ctx.revert()`; точечно — `gsap.killTweensOf(el)` |
| ScrollTrigger | `trigger.kill()` или `ctx.revert()` |
| `motion-v` | выход анимируется через `AnimatePresence`, подписки снимаются при unmount |
| WAAPI | `anim.cancel()` или `el.getAnimations().forEach(a => a.cancel())` |
| Слушатели, rAF, observers | `onUnmounted` + `removeEventListener` / `cancelAnimationFrame` / `disconnect()` |

В SSR всё, что трогает `document`/`window`, должно вызываться только из `onMounted` — библиотеки анимаций не умеют работать с серверным рендером.

## Связанное

- [[Transitions & TransitionGroup]]
- [[VueUse (The Standard Library)]]
- [[Accessibility (a11y) & vue-a11y]]
- [[Performance Optimization]]
- [[CSS-in-JS in Vue]]
