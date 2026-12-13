---
type: practice
tags:
  - vue/practice
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lab 05 — SSR and Hydration
> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vite 8.4 (Rolldown), `@vue/server-renderer` 3.5.47. `<Suspense>` остаётся экспериментальным; lazy hydration (`hydrate: hydrateOnVisible()`) — стабильный API с 3.5.

SSR отдаёт готовый HTML, но до гидрации он «мёртвый»: обработчиков нет, реактивности нет. Гидрация проходит по серверному дереву, создаёт компоненты и навешивает слушателей, **не создавая DOM заново** — и обязана совпасть с разметкой узел в узел, иначе Vue выбрасывает ветку и монтирует её повторно. Лаборатория поднимает минимальный SSR на Vite, ломает гидрацию руками, чинит её и откладывает гидрацию тяжёлого блока.

## Цель
- Поднять SSR на `createSSRApp` + `renderToString` без Nuxt, чтобы видеть механику.
- Поймать и починить три класса mismatch: время/локаль, браузерные API, невалидный HTML.
- Отложить гидрацию блока отзывов до появления в вьюпорте и замерить эффект.

## Контекст
Страница товара: карточка (нужна в первом экране и в SEO), блок отзывов ниже сгиба (тяжёлый, интерактивность нужна редко), «похожие товары» (статичны). Стек — Vite 8, Vue 3.5, без Nuxt; сервер — обычный Node-http с middleware-режимом Vite в dev.

Схема: что происходит между запросом и интерактивной страницей.

```mermaid
sequenceDiagram
    participant B as Браузер
    participant S as Сервер
    B->>S: GET /product/42
    S->>S: createSSRApp и renderToString
    S-->>B: HTML с разметкой и данными
    B->>B: entry-client и гидрация
    alt разметка совпала
        B-->>B: интерактивность без перерисовки
    else mismatch
        B->>B: ветка монтируется заново
    end
```

## Шаги
### Шаг 1. Два входа
```ts
// src/entry-server.ts
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import App from './App.vue'
export async function render(url: string) {
  // router.push(url) и загрузка данных до рендера — опущены
  const app = createSSRApp(App)
  const pinia = createPinia()           // новый инстанс на каждый запрос
  app.use(pinia)
  const html = await renderToString(app)
  return { html }
}
```

`createPinia()` внутри `render` — не стилистика: модульный синглтон на сервере пережил бы запрос и отдал одному пользователю состояние другого. Сервер: `middlewareMode: true` в dev и `vite.middlewares`, в прод — статика `dist/client` и импорт `dist/server/entry-server.js` после `vite build --ssr`.

### Шаг 2. Гидрация и передача состояния
```ts
// src/entry-client.ts
import { createSSRApp } from 'vue'
import { createPinia } from 'pinia'
import { parse } from 'devalue'
import App from './App.vue'
const app = createSSRApp(App)
const pinia = createPinia()
const el = document.getElementById('pinia-state')
if (el?.textContent) pinia.state.value = parse(el.textContent)   // до первого useStore()
app.use(pinia)
app.mount('#app')
```

Сервер кладёт состояние в `<script type="application/json" id="pinia-state">` через `stringify(pinia.state.value)` (`devalue` переживает `Date`, `Map`, циклические ссылки и экранирует `</script>`). Порядок восстановления критичен: стор, созданный до `pinia.state.value = ...`, получит дефолт, и HTML разойдётся с клиентским деревом.

### Шаг 3. Сломать и починить mismatch
❌ В шаблоне `{{ new Date().toLocaleTimeString('ru-RU') }}` и `v-if="window.innerWidth > 900"`: сервер и клиент гарантированно дадут разное, а `window` на сервере не существует.

```vue
<!-- ✅ решение: браузерные данные только после монтирования, id — через useId -->
<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
const mounted = ref(false)
const time = ref('')
const titleId = useId()
onMounted(() => { mounted.value = true; time.value = new Date().toLocaleTimeString('ru-RU') })
</script>

<template>
  <p :id="titleId" aria-live="polite">{{ mounted ? time : '—' }}</p>
</template>
```

Третий класс — невалидная вложенность: `<p><div>…</div></p>` браузер разбирает иначе, чем шаблон, и серверный HTML приходит уже «переписанным». Для неизбежных расхождений (локаль, часовой пояс) есть осознанный `data-allow-mismatch="text"`. В staging включите `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true'` через `define` — в прод-сборке предупреждений нет по умолчанию.

### Шаг 4. Lazy hydration
```ts
import { defineAsyncComponent, hydrateOnVisible } from 'vue'
const Reviews = defineAsyncComponent({
  loader: () => import('./Reviews.vue'),
  hydrate: hydrateOnVisible({ rootMargin: '200px' }),
})
```

`hydrate` работает только при SSR и только у `defineAsyncComponent`: серверный HTML рендерится сразу (компонент участвует в `renderToString`), а на клиенте код компонента скачивается и гидрируется при подходе к вьюпорту. Для «по клику» — `hydrateOnInteraction(['click', 'focus'])`, для некритичного — `hydrateOnIdle(2000)`. Событие, запустившее гидрацию, проигрывается заново, поэтому клик не теряется.

## Чек-лист приёмки
- [ ] `curl` отдаёт карточку товара с текстом и ценами без выполнения JS.
- [ ] В консоли dev нет `Hydration node mismatch` / `Hydration text mismatch`.
- [ ] В шаблонах нет `window`, `Date.now()`, `Math.random()` во время рендера; `id` уникальны и совпадают на сервере и клиенте (`useId`).
- [ ] Блок отзывов не гидрируется до подхода к вьюпорту (видно по Network/Performance).
- [ ] TBT и время гидрации зафиксированы до и после lazy hydration.

## Как проверить
```bash
bunx vite build && bunx vite build --ssr src/entry-server.ts --outDir dist/server
node server.js
curl -s localhost:3000/product/42 | grep -c 'product-card'
```

1. Отключите JS в браузере: страница должна показывать контент, а не пустой `<div id="app">`.
2. Performance: найдите в трейсе `hydrate` и сверьте long tasks до/после `hydrateOnVisible` — уходить должно время гидрации, а не LCP.
3. Elements: у ленивого компонента до гидрации в DOM остаются комментарии-маркеры `<!--[-->` / `<!---->`; после — исчезают.

## Вопросы
### 1. Что именно делает гидрация и почему серверный HTML «мёртвый»?
<details><summary>Ответ</summary>
`renderToString` отдаёт строку разметки без компонентов: нет реактивных эффектов и слушателей. Гидрация проходит по существующим узлам, создаёт компоненты, восстанавливает связи и навешивает обработчики, не вызывая `createElement` для совпавших узлов. При расхождении ветка выбрасывается и монтируется заново — это и есть потеря производительности и мигание.
</details>

### 2. Почему `toLocaleTimeString()` в шаблоне даёт mismatch и как правильно?
<details><summary>Ответ</summary>
Сервер и браузер могут жить в разных часовых поясах и локалях, поэтому строки не совпадут. Правильно — рендерить время только после `onMounted` (сервер и первый клиентский рендер дают одинаковый плейсхолдер), либо осознанно разрешить расхождение через `data-allow-mismatch="text"`, если содержимое не влияет на интерактивность.
</details>

### 3. Чем `hydrateOnVisible` лучше `hydrateOnIdle` и когда наоборот?
<details><summary>Ответ</summary>
`hydrateOnVisible` привязывает работу к реальной потребности: блок ниже сгиба не гидрируется, пока пользователь до него не доскроллил, — экономия main thread на старте. `hydrateOnIdle` гидрирует, как только браузер простаивает, — это лучше для блоков, которые почти наверняка понадобятся, но не в первом кадре. Комбинировать их в одном компоненте нельзя: стратегия одна.
</details>

### 4. Что будет, если восстановить `pinia.state.value` после первого `useStore()`?
<details><summary>Ответ</summary>
Стор создастся с дефолтным состоянием и попадёт в рендер, а восстановление применится поверх уже после монтирования. Серверный HTML при этом содержит другие значения — получите mismatch, а затем второй рендер. Поэтому `pinia.state.value = parse(...)` выполняется до `app.use(pinia)` и до любых вызовов сторов.
</details>

### 5. Почему `v-if="isClient"` вокруг всего приложения — плохой SSR?
<details><summary>Ответ</summary>
Сервер отдаст пустой контейнер, клиент отрисует всё заново: SSR-выгода (LCP, SEO) теряется, а гидрация превращается в обычный CSR-рендер с лишним прыжком layout. Границы «только на клиенте» надо делать узкими — вокруг конкретного виджета, часов, карты или редактора, а не вокруг приложения.
</details>

## Связанное
- [[Server-Side Rendering (SSR)]]
- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]
- [[Hydration Mismatches (Debugging)]]
- [[SSR with Pinia]]
- [[Lab 04 — Pinia and Async]]
