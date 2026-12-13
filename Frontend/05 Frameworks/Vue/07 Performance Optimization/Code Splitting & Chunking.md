---
type: note
tags:
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Code Splitting & Chunking

> [!info] Актуально на декабрь 2026: Vue 3.5.47, Vite 8.4.2 на Rolldown 1.5.0. В Vite 8 объектная форма `manualChunks` удалена, функциональная — deprecated; вместо неё `output.codeSplitting`.

Code splitting — это разбиение бандла на чанки, которые загружаются по требованию или параллельно. В Vue точки разреза задаются динамическим `import()`, `defineAsyncComponent` и ленивыми маршрутами; сборщик превращает каждый вызов в отдельный чанк. Цель — не «много маленьких файлов», а маленький начальный JS и предсказуемая загрузка остального.

## Динамический import

Любой `import()` — граница чанка:

```ts
// utils/export.ts
interface Row { [key: string]: unknown }

export async function exportToCsv(rows: Row[]) {
  // библиотека на 80 КБ нужна только по клику
  const { default: Papa } = await import('papaparse')
  return Papa.unparse(rows)
}
```

```ts
// ❌ статический импорт — библиотека в начальном бандле
import Papa from 'papaparse'

// ✅ динамический import — отдельный чанк
const { default: PapaLazy } = await import('papaparse')
```

Vite/Rolldown создаёт отдельный чанк для модуля и его уникальных зависимостей; общие зависимости выносятся в shared-чанк автоматически.

Схема: точка разреза в коде превращается в отдельный чанк, а стратегия загрузки решает, когда он попадёт в браузер.

```mermaid
flowchart TD
    A["Динамический import или defineAsyncComponent"] --> B["Сборщик создаёт отдельный чанк"]
    B --> C["Общие зависимости уходят в shared-чанк"]
    C --> D{"Нужен на первом экране?"}
    D -- "да" --> E["modulepreload: параллельная загрузка"]
    D -- "нет" --> F["Чанк ждёт вызова import"]
    F --> G["Наведение или фокус: prefetch"]
    G --> H["Клик или переход: загрузка чанка"]
    H --> I["Парсинг и выполнение"]
    E --> I
    I --> J["Анализ: visualizer и бюджет в CI"]
```

## defineAsyncComponent

Для компонентов используется обёртка Vue:

```vue
<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import ChartSkeleton from './ChartSkeleton.vue'
import ChartError from './ChartError.vue'

const HeavyChart = defineAsyncComponent({
  loader: () => import('./HeavyChart.vue'),
  loadingComponent: ChartSkeleton,
  delay: 200,                 // не показывать скелетон первые 200 мс
  errorComponent: ChartError,
  timeout: 10_000,
})
</script>

<template>
  <HeavyChart :series="series" />
</template>
```

`delay: 200` смягчает мигание: на быстром соединении компонент успевает загрузиться до появления заглушки. `errorComponent` показывается при reject, `timeout` — если загрузка превысила лимит.

Для SSR в Vue 3.5+ можно отложить гидрацию:

```ts
import { defineAsyncComponent, hydrateOnVisible } from 'vue'

const Reviews = defineAsyncComponent({
  loader: () => import('./Reviews.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '200px' }),
})
```

Сервер отдаёт HTML сразу, клиент гидрирует блок, когда тот приблизился к вьюпорту. Это уменьшает начальный объём JS и время гидрации.

## Route-level splitting

Самый большой выигрыш — ленивые маршруты. Начальный бандл содержит только оболочку и текущую страницу.

```ts
// router/index.ts
import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: () => import('../views/HomeView.vue'),
    },
    {
      path: '/reports',
      component: () => import('../views/ReportsView.vue'),
      children: [
        {
          path: ':id',
          component: () => import('../views/ReportDetail.vue'),
        },
      ],
    },
    {
      path: '/admin',
      component: () => import('../views/AdminLayout.vue'),
      children: [
        { path: '', component: () => import('../views/AdminDashboard.vue') },
      ],
    },
  ],
})
```

Правила:

- Не грузи лениво то, что нужно на первом экране: получишь водопад «загрузили оболочку → загрузили страницу».
- Группируй связанные экраны в один чанк, если пользователь почти всегда посещает их вместе.
- Не делай ленивым layout, внутри которого сразу рендерится контент: layout и первая страница должны грузиться параллельно или статически.

## manualChunks в Vite 8 / Rolldown

В Vite 8 сборщик — Rolldown. Опция `build.rollupOptions` переименована в `build.rolldownOptions` (старое имя deprecated), а `output.manualChunks`:

- **объектная форма** (`{ vendor: ['vue'] }`) больше не поддерживается;
- **функциональная форма** работает, но deprecated;
- рекомендуемая замена — `output.codeSplitting.groups`.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vue-vendor',
              test: /node_modules[\\/](vue|vue-router|pinia|@vue)[\\/]/,
              priority: 30,
            },
            {
              name: 'ui-vendor',
              test: /node_modules[\\/](reka-ui|@floating-ui|@tanstack)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor',
              test: /node_modules/,
              priority: 10,
              minSize: 20_000,
            },
          ],
        },
      },
    },
  },
})
```

`groups` — список групп; при пересечении `test` выигрывает группа с большим `priority`. `minSize` не даёт плодить микрочанки, `maxSize` ограничивает крупные, `minShareCount` выделяет общий чанк только если модуль используется несколькими входами.

> [!warning] Не настраивай `manualChunks`/`codeSplitting` «по одному пакету на чанк». Каждый чанк — отдельный запрос, запись в кэш и единица парсинга. В большинстве приложений достаточно 3–6 групп: фреймворк, UI-библиотека, тяжёлые вендоры, общий код.

## Предзагрузка

Vite автоматически вставляет `<link rel="modulepreload">` для входного чанка и его прямых статических импортов. Динамические чанки **не** предзагружаются: иначе splitting теряет смысл.

```ts
// vite.config.ts — управление polyfill предзагрузки
export default defineConfig({
  build: {
    modulePreload: { polyfill: true },
  },
})
```

Для prefetch следующего маршрута используй `<link rel="prefetch">` или динамический import по наведению/фокусу:

```ts
const routeLoaders = {
  reports: () => import('../views/ReportsView.vue'),
  admin: () => import('../views/AdminDashboard.vue'),
} as const

export function prefetchRoute(name: keyof typeof routeLoaders) {
  const run = () => { void routeLoaders[name]() }
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 2000 })
  else setTimeout(run, 300)
}
```

```vue
<RouterLink to="/reports" @mouseenter="prefetchRoute('reports')" @focus="prefetchRoute('reports')">
  Отчёты
</RouterLink>
```

Браузер закэширует модуль, и переход не будет ждать сеть. Не делай prefetch всех маршрутов сразу — это вернёт объём начальной загрузки.

## Анализ бандла

| Инструмент | Что даёт | Как подключить |
|---|---|---|
| `rollup-plugin-visualizer` | Treemap по модулям, gzip/brotli | Плагин в `build.rolldownOptions.plugins` |
| `vite-bundle-visualizer` | Быстрый отчёт без правки конфига | `npx vite-bundle-visualizer` |
| `source-map-explorer` | Разбор по исходникам, если есть sourcemaps | `npx source-map-explorer dist/assets/*.js` |
| `build.chunkSizeWarningLimit` | Предупреждение о крупных чанках | Опция Vite, по умолчанию 500 КБ |

```ts
import { visualizer } from 'rollup-plugin-visualizer'

export default defineConfig({
  build: {
    rolldownOptions: {
      plugins: [
        visualizer({
          filename: 'dist/stats.html',
          gzipSize: true,
          brotliSize: true,
          template: 'treemap',
        }),
      ],
    },
  },
})
```

Смотри не на абсолютный размер, а на **начальный** набор чанков: entry + всё, что он статически импортирует. Отдельно проверь, не попали ли в начальный бандл админка, редактор, библиотека графиков и locale-файлы.

Бюджет в CI можно закрепить `size-limit`:

```json
{ "size-limit": [{ "name": "initial", "path": "dist/assets/index-*.js", "limit": "180 kB" }] }
```

Или собственным скриптом, который читает `dist/.vite/manifest.json` и суммирует размеры входных чанков. `chunkSizeWarningLimit` — только предупреждение, сборку он не валит.

## Типичные ошибки

- **Ленивая загрузка всего.** 30 маршрутов по 5 КБ дают 30 запросов и водопады; мелкие экраны лучше объединять.
- **Динамический import внутри рендера.** `defineAsyncComponent` создаёт компонент при каждом вызове; объявляй его на уровне модуля.
- **Дублирование Vue.** Если в группах неверно указан `test`, Vue может попасть в два чанка; проверяй visualizer.
- **Импорт всей библиотеки.** `import _ from 'lodash'` тянет всё; `lodash-es` + именованные импорты tree-shake-ятся.
- **Асинхронный компонент на первом экране без preload.** Пользователь видит скелетон дольше, чем нужно.

## Связанное

- [[defineAsyncComponent]]
- [[Lazy Loading Routes]]
- [[Vite & Rolldown]]
- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]
- [[Performance Optimization]]
