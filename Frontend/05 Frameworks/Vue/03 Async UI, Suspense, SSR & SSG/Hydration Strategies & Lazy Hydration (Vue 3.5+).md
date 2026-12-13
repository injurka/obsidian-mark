---
type: note
tags:
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Hydration Strategies & Lazy Hydration (Vue 3.5+)

Ленивая гидрация — это отложенный старт интерактивности: HTML уже в браузере, но код компонента загружается и «оживляет» его позже, по триггеру. Появилась в Vue 3.5 как опция `hydrate` у `defineAsyncComponent`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `hydrate: hydrateOnVisible()` и соседние стратегии — **стабильные** API с 3.5; lazy hydration в Nuxt — с 3.16, серверные острова в Nuxt остаются экспериментальными.

Схема: выбор стратегии `hydrate` по моменту, когда компонент реально нужен пользователю.

```mermaid
flowchart TD
  Q{"Компонент нужен на первом экране?"} -->|"да"| Sync["Обычная гидрация при mount"]
  Q -->|"нет"| T{"Что запускает гидрацию?"}
  T -->|"вьюпорт"| V["hydrateOnVisible"]
  T -->|"простой"| I["hydrateOnIdle"]
  T -->|"клик или фокус"| N["hydrateOnInteraction"]
  T -->|"медиазапрос"| M["hydrateOnMediaQuery"]
  V --> L["Загрузка чанка и гидрация"]
  I --> L
  N --> L
  M --> L
  L --> R["Интерактивный компонент"]
```

## Почему гидрация — это расход

При SSR браузер получает готовую разметку, но она «мёртвая»: обработчиков нет. Гидрация проходит по всему дереву, создаёт компоненты, восстанавливает реактивность и навешивает слушателей. Это работа в main thread на старте — прямой вклад в TBT и INP. Побочный эффект полной гидрации — сверка разметки: серверный HTML должен совпасть с клиентским деревом узел в узел, иначе Vue выбрасывает несовпавшие узлы (hydration mismatch).

Для страницы с шапкой, hero-блоком и формой это нормально. Для лендинга, где 60% DOM — статические блоки и виджеты ниже сгиба, платить за них на первом экране бессмысленно.

## `hydrate`: четыре встроенных стратегии

```ts
import {
  defineAsyncComponent,
  hydrateOnIdle,
  hydrateOnInteraction,
  hydrateOnMediaQuery,
  hydrateOnVisible,
} from 'vue'
```

| Стратегия | Триггер | Типичный кейс |
|---|---|---|
| `hydrateOnIdle(maxTimeout?)` | `requestIdleCallback` | некритичные виджеты, аналитика в UI |
| `hydrateOnVisible(options?)` | `IntersectionObserver` | блоки ниже сгиба, «показать ещё» |
| `hydrateOnInteraction(events)` | одно событие или массив событий на корне компонента | меню, поповеры, поиск |
| `hydrateOnMediaQuery('(max-width: 500px)')` | совпадение media query | мобильное меню, desktop-only панели |

```ts
// components/lazy.ts
export const Reviews = defineAsyncComponent({
  loader: () => import('./Reviews.vue'),
  // начать гидрацию за 200px до входа в вьюпорт
  hydrate: hydrateOnVisible({ rootMargin: '200px' }),
})

export const Chart = defineAsyncComponent({
  loader: () => import('./Chart.vue'),
  hydrate: hydrateOnIdle(2000), // либо по idle, либо принудительно через 2 с
})

export const SearchBox = defineAsyncComponent({
  loader: () => import('./SearchBox.vue'),
  hydrate: hydrateOnInteraction(['click', 'focus']),
})

export const MobileMenu = defineAsyncComponent({
  loader: () => import('./MobileMenu.vue'),
  hydrate: hydrateOnMediaQuery('(max-width: 640px)'),
})
```

> [!tip] При `hydrateOnInteraction` событие, которое запустило гидрацию, **проигрывается заново** после её завершения — клик по кнопке не теряется.

Стратегии импортируются по отдельности: это сделано для tree-shaking, неиспользуемые не попадут в бандл.

## Своя стратегия

```ts
import type { HydrationStrategy } from 'vue'

// гидратация после согласия на cookies
export const hydrateAfterConsent: HydrationStrategy = (hydrate, forEachElement) => {
  const controller = new AbortController()

  // корень может быть фрагментом — обходим все корневые элементы
  forEachElement((el) => el.setAttribute('data-pending', ''))

  const onConsent = () => hydrate()
  window.addEventListener('consent:accepted', onConsent, {
    once: true,
    signal: controller.signal,
  })

  // teardown: вызовется, если компонент размонтирован до гидрации
  return () => controller.abort()
}
```

```ts
const Banner = defineAsyncComponent({
  loader: () => import('./Banner.vue'),
  hydrate: hydrateAfterConsent,
})
```

## Заодно про `defineAsyncComponent`

Ленивая гидрация живёт в том же объекте опций:

```ts
const Heavy = defineAsyncComponent({
  loader: () => import('./Heavy.vue'),
  loadingComponent: Spinner,   // игнорируется внутри Suspense (suspensible: true)
  delay: 200,                  // задержка перед показом loadingComponent
  errorComponent: LoadError,
  timeout: 3000,               // по истечении — errorComponent
  suspensible: false,          // не отдавать ожидание родительскому Suspense
  hydrate: hydrateOnVisible(), // работает только при SSR
})
```

Без SSR `hydrate` не делает ничего: остаётся обычный code splitting.

## `data-allow-mismatch`

Ленивая гидрация не отменяет сверку разметки. Если расхождение неизбежно (локаль, часовой пояс, форматирование чисел), его точечно разрешают атрибутом:

```html
<time data-allow-mismatch="text">{{ formatted }}</time>
```

Значения: `text`, `children`, `class`, `style`, `attribute`; без значения разрешается любой тип. Это не лечение причины — только подавление предупреждения. См. [[Hydration Mismatches (Debugging)]].

## Lazy hydration в Nuxt

Два способа: префикс `Lazy` у компонента (с Nuxt 3.16) и макрос `defineLazyHydrationComponent`.

```vue
<template>
  <LazyChart hydrate-on-visible />
  <LazyComments hydrate-on-idle="3000" />
  <LazyMenu hydrate-on-interaction="mouseover" />
  <LazyMobileNav hydrate-on-media-query="(max-width: 768px)" />
</template>
```

```ts
// explicit-вариант с макросом
const LazyHydrationMyComponent = defineLazyHydrationComponent(
  'visible', // 'visible' | 'idle' | 'interaction' | 'mediaQuery' | 'time' | 'if'
  () => import('./components/MyComponent.vue'),
)
```

```vue
<template>
  <LazyHydrationMyComponent :hydrate-on-visible="{ rootMargin: '100px' }" />
</template>
```

Ограничения из документации Nuxt:

- работает только в SFC и только когда проп указан в шаблоне (не через спред `v-bind`);
- не работает с прямым импортом из `#components`;
- одна стратегия на компонент;
- **любое изменение пропса немедленно запускает гидрацию** — даже у `hydrate-never`;

## Стоимость и когда применять

| Плюс | Цена |
|---|---|
| Меньше JS в критическом пути → лучше TBT/INP | дополнительный сетевой запрос за чанком |
| Тяжёлые зависимости (графики, редакторы) не грузятся зря | до гидрации интерфейс не отвечает; неверный триггер = «мёртвая» кнопка |
| Работает с SSR-разметкой: контент виден и индексируется | не помогает при CSR: там всё равно нужен JS для рендера |
| Точная настройка под сценарий (видимость, ввод, медиа) | сложнее тестировать: состояние «ещё не гидратировано» — отдельный кейс |

Правило: ленивая гидрация выгодна, когда компонент **ниже первого экрана**, **не нужен сразу** и **дорог по JS**. Для шапки, формы входа и главного CTA — обычная гидрация.

## Пример: страница статьи

```vue
<script setup lang="ts">
import { defineAsyncComponent, hydrateOnIdle, hydrateOnVisible } from 'vue'

// график статистики — ниже сгиба и тяжёлый
const StatsChart = defineAsyncComponent({
  loader: () => import('./StatsChart.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '150px' }),
})

// комментарии — не блокируют чтение, грузим в простое
const Comments = defineAsyncComponent({
  loader: () => import('./Comments.vue'),
  hydrate: hydrateOnIdle(4000),
})
</script>

<template>
  <article>
    <h1>{{ title }}</h1>
    <p class="lead">{{ lead }}</p>
    <StatsChart :post-id="id" />
    <Comments :post-id="id" />
  </article>
</template>
```

HTML статьи приходит с сервера сразу, а `StatsChart` и `Comments` становятся интерактивными по своим триггерам. Для проверки эффекта измеряй TBT/INP до и после — [[Vue DevTools Profiler & Web Vitals]].

## Связанное

- [[Hydration Mismatches (Debugging)]]
- [[Server-Side Rendering (SSR)]]
- [[defineAsyncComponent]]
- [[Islands Architecture (Vue)]]
- [[Async UI & Hydration]]
