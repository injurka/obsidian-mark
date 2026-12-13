---
type: note
tags:
  - vue/ecosystem
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# VueUse (The Standard Library)

VueUse — де-факто стандартная библиотека композаблов: 200+ функций на реактивность Vue, от `useLocalStorage` до `useWebSocket`. Каждая — маленький composable без глобального состояния, tree-shakeable и с оглядкой на SSR, поэтому писать `document.addEventListener` руками в проекте почти никогда не нужно.

> [!info] Актуально на декабрь 2026: `@vueuse/core` 15.1.0 (2026-11-23), peer — Vue ^3.5.0, Node ≥ 22. VueUse 15 удалил хелпер `templateRef` (вместо него `useTemplateRef` из Vue 3.5) и прекратил поддержку Node 20.

## Установка

```bash
npm i @vueuse/core
npm i -D @vueuse/nuxt   # Nuxt: авто-импорт всех композаблов
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@vueuse/nuxt'],
})
```

В Nuxt-модуле функции доступны без импортов и не дублируются в бандле. В обычном Vue-проекте — обычный импорт: `import { useLocalStorage } from '@vueuse/core'`. Пакет ESM-only, побочных эффектов на импорте нет, поэтому неиспользованное вырезается бандлером полностью — импортировать «всю библиотеку» невозможно.

## Категории

Схема: карта категорий — по ней быстрее вспомнить, в каком разделе искать функцию, чем листать сайт.

```mermaid
flowchart LR
  R["VueUse 15"] --> S["State<br/>useLocalStorage"]
  R --> E["Elements<br/>useElementSize"]
  R --> B["Browser<br/>useMediaQuery"]
  R --> SN["Sensors<br/>useMouse"]
  R --> N["Network<br/>useFetch"]
  R --> AN["Animation и время<br/>useIntervalFn"]
  R --> W["Watch<br/>watchDebounced"]
  R --> CU["Component<br/>useVModel"]
```

| Категория | Что внутри |
|---|---|
| **State** | хранилища и история: `useLocalStorage`, `useSessionStorage`, `useRefHistory`, `useAsyncState`, `useToggle`, `useCounter` |
| **Elements** | размеры, видимость, скролл DOM-элемента: `useElementSize`, `useElementBounding`, `useIntersectionObserver`, `useResizeObserver`, `useScroll` |
| **Browser** | API браузера: `useMediaQuery`, `usePreferredDark`, `useClipboard`, `useEventListener`, `useFullscreen`, `useTitle`, `usePermission` |
| **Sensors** | устройства и ввод: `useMouse`, `useKeyModifier`, `useGeolocation`, `useBattery`, `useOnline`, `useSwipe`, `useInfiniteScroll` |
| **Network** | запросы и сокеты: `useFetch`, `useWebSocket`, `useEventSource` |
| **Animation** | таймеры, tween, RAF: `useIntervalFn`, `useTimeoutFn`, `useTransition`, `useRafFn`, `useTimestamp` |
| **Watch** | удобные обёртки над `watch`: `watchDebounced`, `watchThrottled`, `watchOnce`, `watchPausable`, `whenever` |
| **Reactivity** | `computedAsync`, `refDebounced`, `refThrottled`, `syncRef`, `toReactive`, `reactivePick` |
| **Component** | `useVModel`, `useVModels`, `useCurrentElement` |
| **Utilities** | `useDebounceFn`, `useThrottleFn`, `useCloned`, `useConfirmDialog`, `useWebWorker` |

Отдельные пакеты: `@vueuse/router` (`useRouteQuery`, `useRouteParams`, `useRouteHash`), `@vueuse/math`, `@vueuse/shared` (примитивы, на которых стоит core), `@vueuse/integrations` (мосты к сторонним библиотекам).

## Топ-20 на каждый день

| Функция | Зачем |
|---|---|
| `useLocalStorage(key, init)` | реактивный `localStorage` с дефолтом и сериализацией |
| `useSessionStorage` | то же, но живёт до закрытия вкладки |
| `useAsyncState(fn, init)` | состояние асинхронной операции без ручных `loading/error` |
| `useRefHistory(ref)` | undo/redo и откат значения |
| `useMediaQuery('(min-width: 768px)')` | реактивный media query |
| `usePreferredDark()` | системная тема |
| `useDark()` / `useColorMode()` | переключатель темы с записью в storage |
| `useEventListener` | подписка с авто-снятием на unmount |
| `useElementSize(el)` | `width`/`height` элемента без ResizeObserver вручную |
| `useIntersectionObserver` | ленивая загрузка, бесконечный скролл |
| `useResizeObserver` / `useMutationObserver` | наблюдение за размерами и DOM-изменениями |
| `useScroll(el)` | позиция скролла и прогресс |
| `useWindowSize()` | размеры окна |
| `useMouse()` | координаты курсора |
| `useKeyModifier('Shift')` | реактивное состояние модификатора |
| `useClipboard()` | копирование с фидбеком `copied` |
| `useDebounceFn` / `useThrottleFn` | дебаунс и троттлинг функций |
| `watchDebounced` | `watch` с задержкой — поиск по вводу |
| `useWebSocket(url)` | сокет с авто-реконнектом и `status` |
| `useVModel(props, 'modelValue', emit)` | удобный `v-model` без ручных эмитов |

## SSR

Почти все функции SSR-безопасны: обращение к `window`/`document` закрыто проверкой `isClient` (`@vueuse/core`), а на сервере возвращается начальное значение. Практические следствия:

- `useLocalStorage` на сервере отдаёт `defaultValue` — рассинхрон с клиентом неизбежен, если значение влияет на разметку; рендери такой блок после `onMounted` или через `<ClientOnly>`.
- Всё, что вешает слушатели (`useEventListener`, `useIntersectionObserver`), подключается в `onMounted`, поэтому ref на элемент должен существовать.
- `useFetch` из VueUse — не `useFetch` из Nuxt: это обёртка над `fetch` с `isFinished`/`isFetching`, без SSR-гидрации. В Nuxt бери Nuxt-версию.

## VueUse 15: что сломалось

- **`templateRef` удалён.** Хелпер дублировал Vue 3.5, поэтому его вырезали: используй `useTemplateRef('name')` из ядра (см. [[useTemplateRef]]).
- **Node 20 больше не поддерживается** — `engines: node >= 22`. На старом CI обнови раннер, иначе установка упадёт по `engines`.
- Остальной API стабилен: миграция с 14.x сводится к замене `templateRef()` и поднятию Node.

## `@vueuse/integrations`

Мосты к чужим библиотекам — сам `@vueuse/core` их не тянет. Пакет объявляет peer-зависимости (`axios`, `fuse.js`, `sortablejs`, `idb-keyval`, `universal-cookie`, `focus-trap`, `jwt-decode`, `qrcode`, `nprogress`), и ты ставишь только то, что используешь.

```ts
import { useAxios } from '@vueuse/integrations/useAxios'
import { useSortable } from '@vueuse/integrations/useSortable'

const { data, isLoading, execute } = useAxios<User[]>('/api/users', { method: 'GET' })

const list = useTemplateRef<HTMLElement>('list')
useSortable(list, items, { animation: 150 }) // drag and drop на sortablejs
```

## Пример: поиск с дебаунсом и ленивой подгрузкой

```vue
<script setup lang="ts">
import { ref, watch } from 'vue'
import { useDebounceFn, useIntersectionObserver, useLocalStorage } from '@vueuse/core'

interface Item { id: number, title: string }

const query = useLocalStorage('search-query', '')   // переживает перезагрузку
const items = ref<Item[]>([])
const page = ref(1)
const hasMore = ref(true)
const sentinel = useTemplateRef<HTMLElement>('sentinel')

async function load() {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query.value)}&page=${page.value}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const chunk: Item[] = await res.json()
  items.value = page.value === 1 ? chunk : [...items.value, ...chunk]
  hasMore.value = chunk.length > 0
}

const search = useDebounceFn(() => {
  page.value = 1
  hasMore.value = true
  load()
}, 300)

watch(query, search)

// догрузка, когда маркер внизу списка попал во вьюпорт
useIntersectionObserver(sentinel, ([entry]) => {
  if (entry?.isIntersecting && hasMore.value) {
    page.value += 1
    load()
  }
})
</script>

<template>
  <input v-model="query" placeholder="Поиск" />
  <ul>
    <li v-for="item in items" :key="item.id">{{ item.title }}</li>
  </ul>
  <div ref="sentinel" />
</template>
```

Здесь три композабла заменили примерно сорок строк ручного кода: сохранение запроса, дебаунс и наблюдатель пересечения.

## Как выбрать, что импортировать

Схема: порядок вопросов при поиске функции — сначала integrations, потом DOM, потом состояние.

```mermaid
flowchart TD
  T["Нужна утилита"] --> Q1{"Сторонняя библиотека?"}
  Q1 -->|"да"| INT["@vueuse/integrations"]
  Q1 -->|"нет"| Q2{"DOM или браузерное API?"}
  Q2 -->|"да"| EL["Elements / Browser / Sensors"]
  Q2 -->|"нет"| Q3{"Реактивное состояние?"}
  Q3 -->|"да"| ST["State / Reactivity"]
  Q3 -->|"нет"| UT["Watch / Utilities / Animation"]
```

> [!tip] Перед тем как писать свой composable, проверь VueUse: половина «велосипедов» в проектах — это `useElementBounding`, `useFocusWithin` или `useTextareaAutosize` с другим названием. Свой код оправдан, когда нужна доменная логика, а не обёртка над браузерным API.

## Связанное

- [[Composables (Vue Core)]]
- [[Async Composables]]
- [[Composable Design Patterns]]
- [[Animation Libraries (VueUse Motion, GSAP)]]
- [[Nuxt 4 & 5]]
