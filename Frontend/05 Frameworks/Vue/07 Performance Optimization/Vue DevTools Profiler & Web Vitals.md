---
type: note
tags:
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vue DevTools Profiler & Web Vitals

> [!info] Актуально на декабрь 2026: Vue DevTools 9 — RC (`9.0.0-rc.6`), требует Vite 8.3+ и `@vitejs/devtools`; стабильная ветка — 8.2.1. Vue 3.5.47.

Профилирование отвечает на два разных вопроса: «что болит у пользователя» (Web Vitals, RUM) и «какой компонент это вызывает» (Vue DevTools, Chrome Performance). Без второго метрика остаётся абстрактным числом, без первого — оптимизируешь то, что красиво выглядит на таймлайне, но не влияет на UX.

## Vue DevTools 9

В v9 DevTools встроен в док Vite DevTools. Установка:

```bash
npm i -D vite-plugin-vue-devtools@rc @vitejs/devtools
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig({
  plugins: [vue(), vueDevTools()],
  devtools: { apply: 'serve' }, // хост Vite DevTools только в dev
})
```

Для v8 достаточно `vueDevTools()` без `devtools`; v9 без хоста Vite DevTools пишет предупреждение. Не ставь v9 в продакшен-пайплайн, пока не выйдет stable: API может меняться.

| Вкладка | Что даёт | Как использовать |
|---|---|---|
| Components | Дерево компонентов, props, state, события | Найти владельца DOM-узла, проверить props |
| Timeline | Время рендера и обновления компонентов | Записать взаимодействие и найти дорогие обновления |
| Graph | Реактивные зависимости выбранного компонента | Понять, что именно триггерит рендер |
| Pages / Router | Маршруты и навигация | Проверить, какой маршрут грузится |
| Pinia | Сторы и их состояние | Исключить лишние обновления из стора |
| Inspect (Vite) | Как Vite трансформирует модули | Проверить, не раздулся ли модуль |
| Inspector (Vite) | Выбор элемента на странице → owning component | Связать DOM с компонентом |

Timeline пишет события, пока вкладка открыта, даже если панель свёрнута. Запись нужно останавливать вручную; длинные сессии дают много шума, поэтому записывай одно взаимодействие за раз.

## Chrome Performance panel

Включи маркеры Vue:

```ts
const app = createApp(App)
app.config.performance = import.meta.env.DEV
```

В таймлайне появятся записи инициализации, компиляции, рендера и патча компонентов. Дальше:

1. Открой Performance, включи запись, выполни одно действие (клик, переход, ввод).
2. Останови запись. Найди длинную задачу (Long Task) или жёлтый блок scripting.
3. Раскрой call tree до `renderComponentRoot`, `patch`, `patchProp`.
4. Сопоставь время с Timeline Vue DevTools: какой компонент рендерился в этот момент.

`app.config.performance` работает только в dev и только при поддержке `performance.mark`. Это маркеры, а не полноценный профайлер: они показывают границы, но не объясняют причину.

## «Почему компонент обновился»

В Vue нет отдельной вкладки why-did-render, как в React DevTools. Есть три инструмента:

**1. `onRenderTriggered` — какая реактивная зависимость перезапустила рендер.**

```vue
<script setup lang="ts">
import { onRenderTrack, onRenderTriggered } from 'vue'

onRenderTriggered((event) => {
  console.log('[trigger]', event.type, event.key, event.oldValue, event.newValue)
})

onRenderTrack((event) => {
  console.log('[track]', event.type, event.key)
})
</script>
```

Хуки работают только в dev. `onRenderTriggered` ловит изменения зависимостей рендер-эффекта, включая props: объект props — `shallowReactive`, поэтому запись нового значения приходит как `set` с ключом prop. Смена слотов и `attrs` может не дать события trigger — они приходят через обновление vnode; для них смотри Timeline и `onUpdated`.

**2. Снимок props — когда нужно увидеть все изменения за один апдейт.**

```ts
import { onBeforeUpdate, onUpdated, useAttrs } from 'vue'

const attrs = useAttrs()
let previousProps: Record<string, unknown> = {}
let previousAttrs: Record<string, unknown> = {}

onBeforeUpdate(() => {
  previousProps = { ...props }
  previousAttrs = { ...attrs }
})

onUpdated(() => {
  for (const key of Object.keys(props)) {
    if (props[key] !== previousProps[key]) {
      console.log('[prop changed]', key, previousProps[key], '→', props[key])
    }
  }
  for (const key of Object.keys(attrs)) {
    if (attrs[key] !== previousAttrs[key]) {
      console.log('[attr changed]', key, previousAttrs[key], '→', attrs[key])
    }
  }
})
```

**3. Graph в Vue DevTools** — показывает, от каких реактивных источников зависит выбранный компонент. Если в графе есть огромный стор или `reactive`-объект, скорее всего, компонент подписан на большее, чем ему нужно.

## Web Vitals

| Метрика | Good | Poor | Что обычно ломает | Куда смотреть в Vue |
|---|---|---|---|---|
| LCP | ≤ 2.5 с | > 4.0 с | CSR, тяжёлый hero-ресурс, render-blocking JS | SSR/SSG, preload, `defineAsyncComponent` |
| INP | ≤ 200 мс | > 500 мс | Долгий обработчик, большой синхронный ререндер | Performance, Timeline, разбиение работы |
| CLS | ≤ 0.1 | > 0.25 | Картинки без размеров, поздние баннеры, шрифты | `width`/`height`, `font-display`, резерв места |
| TTFB | ≤ 800 мс | > 1800 мс | Медленный сервер/SSR, отсутствие кэша | SSR-кэш, стриминг, CDN |

Пороговые значения — из `web-vitals` (LCP `[2500, 4000]`, INP `[200, 500]`, CLS `[0.1, 0.25]`, TTFB `[800, 1800]`).

## RUM: собрать метрики с attribution

```ts
// rum.ts
import { onCLS, onINP, onLCP, onTTFB } from 'web-vitals/attribution'
import type { MetricWithAttribution } from 'web-vitals'

function report(metric: MetricWithAttribution) {
  const value = metric.name === 'CLS'
    ? Number(metric.value.toFixed(4))
    : Math.round(metric.value)

  const payload = {
    name: metric.name,
    value,
    rating: metric.rating,
    id: metric.id,
    route: location.pathname,
    release: import.meta.env.VITE_RELEASE,
    attribution: metric.attribution,
  }

  const body = new Blob([JSON.stringify(payload)], { type: 'application/json' })
  navigator.sendBeacon('/api/rum', body)
}

onLCP(report)
onINP(report)
onCLS(report)
onTTFB(report)
```

`sendBeacon` не блокирует выгрузку страницы и работает при уходе пользователя со страницы. Отправляй p75, а не среднее: среднее скрывает хвост, из-за которого страдают реальные пользователи. Сэмплируй (например, 10–20% сессий) и не отправляй PII.

## Связать метрику с компонентом

1. **RUM даёт селектор и время.** У LCP это `attribution.target` (CSS-селектор) и `lcpEntry.element`; у INP — `attribution.interactionTarget`; у CLS — `largestShiftTarget`.
2. **Воспроизведи** на throttled CPU/network в Chrome DevTools.
3. **Найди long task** в Performance panel и время рендера Vue-компонента по маркерам.
4. **Открой Timeline Vue DevTools** и найди компонент, чей render/update попал в этот интервал.
5. **Inspector** (v9) выбери элемент на странице — DevTools покажет owning component; либо найди его по `data-testid` в Components.
6. **Проверь Graph**: не подписан ли компонент на весь стор/большой объект.
7. **Сравни p75 до/после** на той же аудитории и маршруте. Лабораторный Lighthouse-скор — не доказательство.

Если селектор слишком общий (`div > span`), добавь на корень компонента `data-component="PriceTable"` и настрой `generateTarget` в `onLCP`/`onINP`/`onCLS`, чтобы attribution возвращал это значение вместо CSS-пути.

Схема: от полевой метрики к инструменту и конкретному компоненту, затем обратно к замеру p75 после фикса.

```mermaid
flowchart TD
  A["RUM: p75 по LCP, INP, CLS, TTFB"] --> B["метрика вне порога?"]
  B -->|"LCP 2.5 с"| C["Network и<br/>Lighthouse"]
  B -->|"INP 200 мс"| D["Performance:<br/>long task"]
  B -->|"CLS 0.1"| E["Layout Shift<br/>regions"]
  B -->|"TTFB 800 мс"| F["Network и<br/>логи SSR"]
  C --> G["attribution.target"]
  D --> G
  E --> G
  F --> G
  G --> H["Components и Graph"]
  H --> I["повторный замер p75"]
```

## Пользовательские метки

Чтобы измерить не только загрузку, но и переходы/взаимодействия:

```ts
// router.ts
import { nextTick } from 'vue'
import { router } from './router'

router.beforeEach((to) => {
  performance.mark(`route:${String(to.name)}:start`)
})

router.afterEach(async (to) => {
  await nextTick()
  const name = String(to.name)
  performance.mark(`route:${name}:end`)
  performance.measure(`route:${name}`, `route:${name}:start`, `route:${name}:end`)
})
```

Метки появятся в Performance panel в дорожке Timings. Для интеракций оборачивай обработчик:

```ts
async function onSearch(query: string) {
  performance.mark('search:start')
  await search(query)
  await nextTick()
  performance.mark('search:end')
  performance.measure('search', 'search:start', 'search:end')
}
```

## Lighthouse и Vite Devtools

- **Lighthouse** — лабораторный замер: mobile preset, throttling, диагностика. Смотри не на общий score, а на LCP, CLS, TBT и конкретные аудиты (`render-blocking-resources`, `unused-javascript`, `largest-contentful-paint-element`). INP — полевая метрика; в лаборатории его проксирует TBT.
- **Vite Devtools** (вкладка Inspect) — сколько времени Vite тратит на трансформацию модулей и плагины. Если dev-сервер тормозит, это здесь, а не в рантайме Vue.
- **`vite --profile`** и `--debug` — для сборки; к пользовательским метрикам отношения не имеют.

## Чек-лист профилирования

- [ ] Собирается production-сборка, включены sourcemaps для анализа.
- [ ] Записано одно взаимодействие, а не десять минут работы.
- [ ] Найдена long task и компонент, чей рендер попал в неё.
- [ ] Проверены props (снимок) и реактивные зависимости (Graph).
- [ ] Метрика измерена в поле (p75), а не только в Lighthouse.
- [ ] После фикса есть сравнение до/после на том же маршруте.

## Связанное

- [[Vue DevTools (Standalone & Vite Plugin)]]
- [[Debugging Reactivity]]
- [[Hydration Mismatches (Debugging)]]
- [[Vite & Rolldown]]
- [[Performance Optimization]]
