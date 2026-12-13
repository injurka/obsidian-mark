---
type: note
tags:
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Hydration Mismatches (Debugging)

Hydration mismatch — расхождение между HTML, который отрендерил сервер, и деревом, которое строит клиентское приложение. Vue не перерисовывает страницу целиком: он сверяет узлы, ругается в консоль и **выбрасывает несовпавшие ветки**, монтируя их заново.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `useId()` и `data-allow-mismatch` — стабильные API с 3.5.

Схема: маршрут диагностики — от предупреждения к первому компоненту в стеке и типовой причине расхождения.

```mermaid
flowchart TD
  W["mismatch в консоли"] --> F["первый компонент в стеке"]
  F --> C{"что не совпало"}
  C --> D1["дата, локаль, random"]
  C --> D2["window, localStorage"]
  C --> D3["разметка: вложенность, дубли id"]
  D1 --> F1["строка с сервера, seed, onMounted"]
  D2 --> F2["только внутри onMounted"]
  D3 --> F3["исправить теги, useId"]
  F1 --> V{"расхождение неизбежно?"}
  F2 --> V
  F3 --> V
  V -->|"нет"| Fix["исправить источник"]
  V -->|"да"| Allow["data-allow-mismatch"]
```

## Суть проблемы

При `createSSRApp().mount()` Vue ожидает, что первый рендер совпадёт с серверным HTML узел в узел. Если нет:

1. Предупреждение в dev-консоль (в prod — только при включённом флаге).
2. Принудительный патч: старые узлы удаляются, новые создаются.
3. Потеря преимущества SSR: лишняя работа, мигание, иногда слетевшие обработчики и фокус.

Мимолётное предупреждение в dev — это будущий визуальный баг в prod на медленном устройстве.

## Как читать предупреждения

Типичные сообщения:

```text
[Vue warn]: Hydration node mismatch:
- Client vnode: div
- Server rendered DOM: <!--placeholder-->
  at <ProductCard> at <Catalog> at <App>
```

```text
[Vue warn]: Hydration text mismatch in <span>
  - rendered on server: "12/13/2026, 2:45:10 PM"
  - expected on client: "13.12.2026, 14:45:10"
  at <Timestamp> at <Card>
```

```text
[Vue warn]: Hydration completed but contains mismatches.
```

Что важно в выводе: **первый `at <Component>`** — очаг проблемы, дальше перечислены родители вплоть до корня. Ищи причину в нём, а не в `App.vue`.

В продакшене детали вырезаны ради размера бандла. Включаются флагом сборки (3.4+):

```ts
// vite.config.ts
export default defineConfig({
  define: { __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true' },
})
```

Включать только для отладки: код ощутимо растёт.

## Типичные причины

| Причина | Пример | Лечение |
|---|---|---|
| Дата/время/локаль | `new Date().toLocaleString()` | рендерить на клиенте (`onMounted`) или передавать готовую строку с сервера |
| Случайность | `Math.random()`, `Date.now()`, `crypto.randomUUID()` | seed, переданный в стейте, либо клиентский рендер |
| Браузерные API | `window`, `localStorage`, `matchMedia` в `setup()` | только в `onMounted` |
| Невалидный HTML | `<div>` внутри `<p>`, `<a>` в `<a>` | исправить разметку: браузер «исправляет» её по-своему |
| Разная ветка по окружению | `import.meta.env.SSR`, `process.env.NODE_ENV` в шаблоне | вынести в state, синхронизировать |
| Внешние мутации DOM | расширения браузера, CDN-оптимизаторы, аналитика | не полагаться на точный DOM; проверять в приватном окне |
| Сторонние библиотеки | виджет вставляет DOM до `mount()` | инициализировать после монтирования |
| Дубли `id` | захардкоженные id в списках | `useId()` / `app.config.idPrefix` |

## Инструменты

**`useId()` (3.5)** — стабильный на сервере и клиенте id. Не вызывать внутри `computed()`.

```vue
<script setup lang="ts">
import { useId } from 'vue'

const inputId = useId()
const hintId = useId()
</script>

<template>
  <label :for="inputId">Email</label>
  <input :id="inputId" :aria-describedby="hintId" />
  <p :id="hintId">Мы не рассылаем спам</p>
</template>
```

Несколько экземпляров приложения на странице — разные префиксы:

```ts
app.config.idPrefix = 'admin' // id вида admin:0, admin:1
```

**Клиентский рендер вместо серверного** — для блоков, которые принципиально зависят от браузера:

```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue'

const mounted = ref(false)
onMounted(() => { mounted.value = true })
</script>

<template>
  <template v-if="mounted">
    <ClientOnlyWidget />
  </template>
  <div v-else class="skeleton" />
</template>
```

В Nuxt и VitePress для этого есть готовый `<ClientOnly>`, в Nuxt — ещё и `.client.vue`-компоненты.

**`data-allow-mismatch` (3.5)** — когда расхождение неизбежно и допустимо:

```html
<time datetime="2026-12-13T14:45:10Z" data-allow-mismatch="text">
  {{ formattedLocalTime }}
</time>
```

Значения: `text`, `children` (только прямые дети), `class`, `style`, `attribute`; без значения — любые типы. Это подавление предупреждения и лишнего патча, а не исправление причины: используй, когда данные действительно не могут совпасть (локаль, часовой пояс пользователя).

## Чек-лист дебага

1. Открой страницу с `nuxt build && nuxt preview` (или `vite build && preview`) — dev-режим иначе собирает шаблоны.
2. Найди в предупреждении последний `at <Component>` — это очаг.
3. Проверь компонент на `Date`, `Math.random`, `window`, `localStorage`, `navigator`, `Intl`.
4. Проверь HTML на вложенность: `<p><div></div></p>`, `<table>` без `<tbody>`, `<a>` в `<a>`, `<li>` вне списка.
5. Сравни серверный HTML (`view-source:`) и клиентский DOM (Elements) — глазами по одному компоненту.
6. Отключи расширения браузера или проверь в приватном окне — внешние мутации дают «фантомные» mismatch.
7. Только после этого — точечный `data-allow-mismatch` с указанием типа.

## Пример: «до и после»

❌ Всё, что может разойтись, вычисляется при рендере:

```vue
<script setup lang="ts">
const now = new Date().toLocaleString('ru-RU') // TZ сервера ≠ TZ клиента
const token = Math.random().toString(36).slice(2) // разные значения
const id = `field-${token}` // разные id в HTML
const theme = localStorage.getItem('theme') // на сервере localStorage нет
</script>

<template>
  <div :id="id" :class="theme">
    <span>{{ now }}</span>
  </div>
</template>
```

✅ Стабильный id, клиентские данные — после гидрации:

```vue
<script setup lang="ts">
import { ref, onMounted, useId } from 'vue'

const id = useId() // одинаков на сервере и клиенте
const theme = ref('light') // одинаковое начальное значение
const localTime = ref('') // сервер отдаёт пустую строку
const mounted = ref(false)

onMounted(() => {
  mounted.value = true
  theme.value = localStorage.getItem('theme') ?? 'light'
  localTime.value = new Date().toLocaleString('ru-RU')
})
</script>

<template>
  <div :id="id" :class="theme">
    <time v-if="mounted">{{ localTime }}</time>
    <time v-else data-allow-mismatch="text">—</time>
  </div>
</template>
```

Правило: **всё, что зависит от окружения, вычисляется в `onMounted`; всё, что должно быть в HTML, приходит с сервера в сериализованном стейте.**

## Практика

**Упражнение.** Воспроизвести четыре mismatch-а и погасить их, оставив подавление только для локали — 35–40 минут.

1. Соберите prod-превью (`vite build && vite preview`) и включите `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true'` в `vite.config.ts`.
2. Внесите по очереди: `new Date().toLocaleString()`, `Math.random()` в `:id`, `localStorage.getItem('theme')` в `setup`, `<div>` внутри `<p>`. Для каждого сохраните текст предупреждения и первый `at <Component>`.
3. Почините: время и тему — в `onMounted`, `id` — через `useId()`, разметку — валидную. Для локали оставьте `data-allow-mismatch="text"` только на `<time>` и объясните, почему это допустимо.
4. Сравните `view-source:` с Elements по одному компоненту и прогоните в приватном окне без расширений: предупреждений быть не должно.

**Критерий готовности:**
- До фикса — 4 предупреждения, каждое с компонентом-очагом; после — 0.
- Серверный HTML и клиентский DOM совпадают по `id` и тексту; `useId` даёт одинаковые значения на сервере и клиенте.

**Вопросы для самопроверки.**
1. Что такое hydration mismatch и что Vue делает с несовпавшей веткой?
   <details><summary>Ответ</summary>Это расхождение серверного HTML и первого клиентского рендера. Vue предупреждает в dev, затем выбрасывает несовпавшие узлы и монтирует их заново — с потерей преимущества SSR, миганием и иногда слетевшим фокусом.</details>
2. Почему dev может молчать, а prod ломаться и зачем флаг `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`?
   <details><summary>Ответ</summary>В prod детали предупреждений вырезаны ради размера бандла, поэтому остаётся только факт расхождения или тишина. Флаг возвращает тексты и компоненты в стеке, но заметно увеличивает бандл — только для отладки.</details>
3. Когда `data-allow-mismatch` оправдан и чем `text` отличается от `children`?
   <details><summary>Ответ</summary>Только для неизбежных расхождений: локаль, часовой пояс, клиентское время. `text` разрешает расхождение текстового узла, `children` — только прямых детей. Это подавление предупреждения и лишнего патча, а не исправление причины.</details>

## Связанное

- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]
- [[Server-Side Rendering (SSR)]]
- [[Async UI & Hydration]]
- [[Lifecycle Hooks]]
- [[Streaming SSR (Vue)]]
