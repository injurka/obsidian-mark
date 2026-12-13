---
type: note
tags:
  - vue/core
  - vue/core/sfc
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Top-level await

`await` на верхнем уровне `<script setup>` превращает компонент в асинхронный: компилятор собирает `async setup()`, а рендер ждёт разрешения промиса. Это самый короткий способ получить данные до первого рендера — и самый дорогой по последствиям: компонент обязан жить под `<Suspense>` (экспериментальным) и блокирует свой участок дерева.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). `<Suspense>` в документации 3.5 помечен как **Experimental Feature**; в чисто-Vapor режиме 3.6 RC Suspense отсутствует.

## Что делает компилятор

```vue
<script setup lang="ts">
interface Post { id: number; title: string }

const res = await fetch('/api/post/1')
if (!res.ok) throw new Error(`HTTP ${res.status}`)
const post = (await res.json()) as Post
</script>

<template>
  <article>{{ post.title }}</article>
</template>
```

Такой `<script setup>` компилируется в `async setup()`. Каждое ожидаемое выражение оборачивается хелпером, который запоминает текущий инстанс компонента и восстанавливает его после `await` (`withAsyncContext` в сгенерированном коде). Без этого после первого `await` перестали бы работать `props`, `provide/inject` и регистрация хуков.

Практическое следствие: top-level `await` разрешён **только** в `<script setup>`. В ручном `async setup()` контекст после `await` теряется, поэтому хуки и `inject()` нужно вызывать до первого ожидания.

## Следствия

1. **Компонент становится async-зависимостью.** `<Suspense>` ждёт его так же, как `defineAsyncComponent`.
2. **Без `<Suspense>` компонент не отрендерится.** В dev-режиме Vue предупреждает: `setup function returned a promise, but no <Suspense> boundary was found in the parent component tree`.
3. **Ошибка `await` отклоняет `setup()`.** Ловится через `onErrorCaptured` родителя или `app.config.errorHandler`; `Suspense` ошибки не перехватывает, он отвечает только за ожидание.
4. **Рендер откладывается целиком.** Пока промис не разрешён, не рисуется ни шаблон, ни дочерние компоненты этого узла.
5. **`onMounted` сработает после разрешения** — жизненный цикл начинается, когда `setup()` завершился.

## Пример с Suspense

```vue
<!-- PostPage.vue -->
<script setup lang="ts">
import { Suspense } from 'vue'
import PostView from './PostView.vue'
</script>

<template>
  <Suspense>
    <PostView :id="1" />

    <template #fallback>
      <p>Загрузка поста…</p>
    </template>
  </Suspense>
</template>
```

```vue
<!-- PostView.vue -->
<script setup lang="ts">
const props = defineProps<{ id: number }>()

const res = await fetch(`/api/posts/${props.id}`)
if (!res.ok) throw new Error(`HTTP ${res.status}`)
const post = (await res.json()) as { title: string }
</script>

<template>
  <h1>{{ post.title }}</h1>
</template>
```

Вложенные async-компоненты собираются в одно ожидание: `Suspense` держит fallback, пока не разрешатся все зависимости поддерева. Это его главная ценность — один общий спиннер вместо трёх.

Схема: состояния, через которые проходит компонент с top-level await.

```mermaid
stateDiagram-v2
    state "Ожидание: fallback" as Pending
    state "Разрешено: контент" as Resolved
    state "Ошибка: reject" as Failed
    [*] --> Pending: async setup стартовал
    Pending --> Resolved: все await выполнены
    Pending --> Failed: любой await отвергнут
    Resolved --> [*]
    Failed --> [*]
```

## SSR-ограничения

| Ограничение | Что происходит |
|---|---|
| Suspense обязателен и на сервере | без него async setup не отрендерится; SSR-рендерер ждёт async-зависимости внутри Suspense |
| Блокировка стрима | пока промис не разрешён, участок не отдаётся; TTFB растёт на длительность запроса |
| Waterfall | последовательные `await` складываются: 200 мс + 200 мс = 400 мс до первого байта |
| Двойной запрос | на клиенте при гидрации `setup()` выполняется снова и делает тот же `fetch` |
| Гидрация | серверный и клиентский результат должны совпасть, иначе hydration mismatch |

Двойной запрос — самая частая проблема самодельного `await fetch` в SSR: сервер сходил за данными, а клиент после гидрации идёт за ними повторно. Именно это решают Nuxt `useAsyncData`/`useFetch`: результат сериализуется в payload и на клиенте берётся из него ([[Nuxt Fetching (useFetch, useAsyncData)]]).

## Альтернативы

| Подход | Loading | SSR | Suspense | Когда использовать |
|---|---|---|---|---|
| `ref` + `onMounted` | вручную | запрос только на клиенте | нет | CSR, виджеты, необязательные данные |
| top-level `await` | fallback Suspense | блокирует компонент | да, экспериментальный | внутренние страницы, прототипы |
| `onServerPrefetch` | вручную | данные до рендера | нет | Vue SSR без Nuxt |
| `useAsyncData` / `useFetch` | `status` + refs | payload, без повторного запроса | нет | Nuxt-приложение |

```ts
// SSR без мета-фреймворка: данные готовятся на сервере, клиент страхует
import { onMounted, onServerPrefetch, ref } from 'vue'
import { fetchPost, type Post } from '@/api/posts'

const post = ref<Post | null>(null)

onServerPrefetch(async () => {
  post.value = await fetchPost(props.id) // выполняется только на сервере
})

onMounted(async () => {
  if (!post.value) post.value = await fetchPost(props.id) // клиентский fallback
})
```

Схема: как выбрать способ загрузки данных до рендера.

```mermaid
flowchart TD
    A["Нужны данные до первого рендера"] --> B{"SSR включён"}
    B -- "да" --> C{"Проект на Nuxt"}
    C -- "да" --> D["useAsyncData или useFetch"]
    C -- "нет" --> E["onServerPrefetch в setup"]
    B -- "нет" --> F{"Нужен общий fallback<br/>на всё поддерево"}
    F -- "да" --> G["top-level await под Suspense<br/>экспериментально"]
    F -- "нет" --> H["ref, onMounted, status"]
```

## Когда top-level await уместен

- Внутренние страницы и админки, где Suspense-регион уже есть и задержка не критична.
- Прототипы и demo-страницы, где важна краткость, а не TTFB.
- Компоненты под существующим `<Suspense>`: добавление ещё одного ожидания ничего не ломает.

Не стоит использовать его для корневого layout, критичных для LCP блоков, списков с пагинацией и всего, что живёт в чисто-Vapor режиме 3.6 RC (там Suspense нет). Для повторяемых запросов с кэшем и инвалидацией лучше подходит слой данных: [[Data Fetching Fundamentals]], [[TanStack Query (Vue Query)]], [[Pinia Colada (Official Async State)]].

## Связанное

- [[Suspense (Experimental)]] — механика ожидания и статус фичи.
- [[Async Composables]] — контракт без Suspense: `status`, отмена, гонки.
- [[script setup]] — что ещё делает компилятор с верхним уровнем.
- [[Server-Side Rendering (SSR)]] — где top-level await блокирует стрим.
- [[Nuxt Fetching (useFetch, useAsyncData)]] — серверная загрузка без двойного запроса.
