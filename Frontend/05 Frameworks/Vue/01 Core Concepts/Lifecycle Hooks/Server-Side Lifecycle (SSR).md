---
type: note
tags:
  - vue/core
  - vue/core/lifecycle
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Server-Side Lifecycle (SSR)

При SSR компонент проходит только «создающую» половину жизненного цикла: сервер один раз выполняет `setup()` и рендерит HTML-строку, без DOM и без обновлений. Всё, что требует браузера или очистки, должно жить в клиентских хуках — иначе таймеры и слушатели останутся висеть на сервере навсегда.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). SSR — стабильная часть ядра (`@vue/server-renderer`).

Схема: полный путь компонента при SSR — сервер отдаёт строку без обработчиков, клиент повторно выполняет `setup()` и гидрирует готовую разметку.

```mermaid
sequenceDiagram
    participant B as Браузер
    participant S as Сервер
    B->>S: запрос страницы
    S->>S: setup и created выполняются
    S->>S: onServerPrefetch ждёт данные
    S->>S: рендер в HTML-строку
    S-->>B: HTML без обработчиков
    B->>B: загрузка и запуск бандла
    B->>B: setup выполняется повторно
    B->>B: beforeMount на готовой разметке
    B->>B: гидрация и навешивание слушателей
    B->>B: mounted
    Note over B: дальше обычный клиентский цикл
```

## Что вызывается, а что нет

| Хук | На сервере | На клиенте |
|---|---|---|
| `setup()` / тело `<script setup>` | **да** | да (при гидрации) |
| `beforeCreate` | **да** | да |
| `created` | **да** | да |
| `onServerPrefetch` | **да** | нет |
| `beforeMount` / `onBeforeMount` | нет | да |
| `mounted` / `onMounted` | нет | да |
| `beforeUpdate` / `updated` | нет | да |
| `beforeUnmount` / `unmounted` | нет | да |
| `activated` / `deactivated` | нет | да |
| `renderTracked` / `renderTriggered` | нет | да (dev) |

На сервере нет DOM-патча и повторных рендеров, поэтому «после монтирования» просто не существует. Единственные хуки, которые реально срабатывают на сервере, — `beforeCreate`, `created` и `onServerPrefetch`.

## `onServerPrefetch`

Асинхронный хук: серверный рендерер ждёт его Promise перед рендером компонента. Это единственный легальный способ «подождать данные» на сервере без `Suspense`.

```vue
<script setup lang="ts">
import { ref, onServerPrefetch, onMounted } from 'vue'

const post = ref<{ title: string; body: string } | null>(null)

async function load() {
  const res = await fetch(`https://api.example.com/posts/${1}`)
  post.value = await res.json()
}

onServerPrefetch(load)

onMounted(async () => {
  // клиентская навигация на этот маршрут: серверного префетча не было
  if (!post.value) await load()
})
</script>
```

Пара «`onServerPrefetch` + проверка в `onMounted`» — стандарт для SSR-приложений без фреймворка. В Nuxt то же самое делает `useAsyncData`/`useFetch`: они сами заводят ключ и передают данные с сервера в клиент, см. [[Nuxt Fetching (useFetch, useAsyncData)]].

## SSR-безопасный код

```ts
// ❌ window и document на этапе setup: на сервере упадёт ReferenceError
const width = ref(window.innerWidth)
const chart = new Chart(document.getElementById('chart'))
```

```ts
// ✅ браузерные API — только в клиентском хуке
import { onMounted, ref } from 'vue'

const width = ref(0)
onMounted(() => {
  width.value = window.innerWidth
  window.addEventListener('resize', () => { width.value = window.innerWidth })
})
```

Три правила:

1. **Никаких браузерных глобалов в `setup()`.** Только в `onMounted` или за проверкой `typeof window !== 'undefined'` (в Vite — `import.meta.env.SSR`, в Nuxt — `import.meta.server`).
2. **Никаких таймеров и подписок в `setup()`.** `onUnmounted` на сервере не вызовется, чистить будет нечего и некому.
3. **Никакого общего изменяемого состояния в модуле.** На сервере модуль живёт один на все запросы: синглтон-состояние утечёт между пользователями. Создавай новый инстанс приложения (и стора) на каждый запрос.

```ts
// ❌ синглтон на весь сервер — cross-request state pollution
const user = reactive({ id: null })

// ✅ состояние — внутри setup() или в фабрике на запрос
export function useUser() {
  return reactive({ id: null as number | null })
}
```

## `mounted` только на клиенте

`onMounted` — штатная граница «здесь можно трогать браузер». Всё, что импортирует `window`/`document` на верхнем уровне модуля, тоже может сломать сервер, поэтому тяжёлые клиентские библиотеки грузят лениво внутри хука:

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'

const chartRef = ref<HTMLElement | null>(null)

onMounted(async () => {
  // библиотека грузится только в браузере
  const { default: Chart } = await import('chart.js/auto')
  if (chartRef.value) new Chart(chartRef.value, { type: 'line', data: { datasets: [] } })
})
</script>

<template>
  <canvas ref="chartRef" />
</template>
```

Если компонент вообще не имеет смысла на сервере (карта, редактор, виджет с `window`), его монтируют только на клиенте: `<ClientOnly>` в Nuxt или `v-if="isMounted"` с флагом, поднятым в `onMounted`.

## Гидрация и `beforeMount`

Гидрация — это «монтирование» на клиенте поверх готового HTML: Vue проходит по серверной разметке, восстанавливает vnode-дерево и навешивает обработчики. `beforeMount` при этом вызывается, но `$el` указывает на уже существующий DOM, а не на свежесозданный.

| Этап | Сервер | Клиент (гидрация) |
|---|---|---|
| `setup()` | да, 1 раз | да, повторно |
| Рендер в HTML | да | нет, используется серверный HTML |
| `beforeMount` | нет | да |
| Вставка/гидрация DOM | нет | да |
| `mounted` | нет | да |

Если разметка сервера и клиента разошлась, Vue пишет hydration mismatch и перерисовывает участок. Причины: `Date.now()`/`Math.random()` в шаблоне, `v-if` по `window`, невалидная вложенность HTML, разные данные на сервере и клиенте. Подробности — [[Hydration Mismatches (Debugging)]].

## `useId` и стабильность разметки

Сгенерированные id — классический источник рассинхрона: `Math.random()` даёт разное значение на сервере и клиенте, и `for`/`aria-labelledby` перестают совпадать.

```vue
<script setup lang="ts">
import { useId } from 'vue'

const id = useId() // 3.5+, стабилен между сервером и клиентом
</script>

<template>
  <label :for="id">Email</label>
  <input :id="id" type="email" />
</template>
```

`useId()` (3.5+) уникален в пределах приложения и одинаков на обеих сторонах. Для нескольких приложений на странице задаётся префикс: `app.config.idPrefix = 'shop'`. В `computed()` его вызывать нельзя — только на верхнем уровне `setup()`.

## Чек-лист SSR-компонента

- Все браузерные API — внутри `onMounted`.
- Данные для первого рендера — через `onServerPrefetch` (или `useAsyncData` в Nuxt).
- Нет `setInterval`/`addEventListener` в `setup()` без клиентской проверки.
- Нет общих мутируемых синглтонов в модулях.
- Нет `Math.random()`/`Date.now()`/`new Date()` в разметке — иначе mismatch.
- `<Teleport>` не целится в `body`; используется отдельный контейнер.
- Тяжёлые клиентские библиотеки — динамическим `import()` внутри `onMounted`.

## Связанное

- [[Server-Side Rendering (SSR)]]
- [[Hydration Mismatches (Debugging)]]
- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]
- [[Composition API Hooks]]
- [[Async UI & Hydration]]
