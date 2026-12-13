---
type: note
tags:
  - vue/async
level: senior
status: experimental
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Suspense
---

# Suspense (Experimental)

`<Suspense>` — встроенный компонент, который ждёт асинхронные зависимости всего поддерева (компоненты с `async setup()`, top-level `await`, async-компоненты) и показывает один общий fallback вместо россыпи локальных спиннеров.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

> [!warning] Статус: **экспериментально**. Официальная документация Vue 3.5 помечает страницу как `Experimental Feature`: «It is not guaranteed to reach stable status and the API may change». Использовать в продакшене можно, но обратная совместимость не гарантируется. В чисто-Vapor режиме 3.6 RC `Suspense` нет — Vapor-компоненты можно рендерить только внутри VDOM-`<Suspense>`.

Схема: жизненный цикл `<Suspense>` — первое ожидание, resolved, затем повторный pending только при замене корневого узла слота.

```mermaid
stateDiagram-v2
  state "Первый рендер" as Start
  state "Ожидание, виден fallback" as Pending
  state "Готово, виден слот default" as Resolved
  state "Замена корня, старый контент" as Replacing
  [*] --> Start
  Start --> Pending: встретилась async-зависимость
  Start --> Resolved: зависимостей нет
  Pending --> Pending: новая зависимость глубже
  Pending --> Resolved: все промисы разрешились
  Resolved --> Replacing: заменили корневой узел
  Replacing --> Resolved: успели до timeout
  Replacing --> Pending: timeout истёк
  Resolved --> [*]
```

## Какую проблему решает

```text
<Suspense>
└─ <Dashboard>
   ├─ <Profile>
   │  └─ <FriendStatus>   (async setup / top-level await)
   └─ <Content>
      ├─ <ActivityFeed>   (async component)
      └─ <Stats>          (async component)
```

Без `Suspense` каждый узел держит собственный `loading` и рисует свой спиннер: три спиннера, контент появляется вразнобой. `Suspense` поднимает ожидание на уровень выше и держит один fallback до готовности всего поддерева.

## Что считается async-зависимостью

1. Компонент с `async setup()`.
2. Компонент с `<script setup>` и top-level `await` — он автоматически становится async-зависимостью (см. [[Top-level await]]).
3. Async-компонент, созданный через `defineAsyncComponent` (см. [[defineAsyncComponent]]).

```vue
<!-- FriendStatus.vue -->
<script setup lang="ts">
import { fetchFriendStatus } from './api'
const status = await fetchFriendStatus() // top-level await → async-зависимость
</script>

<template>
  <span>{{ status.label }}</span>
</template>
```

## Async-компоненты и suspensible

Async-компоненты **suspensible по умолчанию**: если выше в цепочке есть `<Suspense>`, он считается зависимостью этого `<Suspense>`, а собственные `loadingComponent`, `errorComponent`, `delay` и `timeout` игнорируются.

```ts
import { defineAsyncComponent } from 'vue'

// участвует в Suspense родителя
const Chart = defineAsyncComponent(() => import('./Chart.vue'))

// opt-out: всегда показывает свой loadingComponent, Suspense его не ждёт
const Map = defineAsyncComponent({
  loader: () => import('./Map.vue'),
  loadingComponent: MapSkeleton,
  suspensible: false,
})
```

## Слоты `#default` и `#fallback`

Оба слота принимают **только один** непосредственный дочерний узел. Нужно два элемента — оберни во `<div>` или `<template>` с одним корнем.

```vue
<Suspense>
  <Dashboard />

  <template #fallback>
    <DashboardSkeleton />
  </template>
</Suspense>
```

## Состояния: pending → resolved

| Состояние | Когда наступает | Что видно |
|---|---|---|
| pending | при первом рендере встретилась async-зависимость | fallback |
| resolved | все встреченные зависимости разрешились | `#default` |
| resolved (без ожидания) | async-зависимостей не встретилось | `#default` сразу |
| повторный pending | заменён **корневой** узел `#default` | старый контент, затем fallback по `timeout` |

Ключевая деталь: после `resolved` новые async-зависимости **глубже** в дереве не возвращают `Suspense` в pending. Сбрасывает его только замена корневого узла слота `#default` (обычно это `v-if`/`:is`/роут).

## `timeout`: когда показывать fallback при замене контента

При повторном ожидании `Suspense` не мигает fallback'ом сразу — он держит старый DOM, пока не истечёт `timeout` (мс). `timeout="0"` переключает на fallback немедленно.

```vue
<!-- onPending/onResolve/onFallback — обычные локальные функции компонента -->
<!-- терпим до 300 мс: быстрые переходы проходят без мигания -->
<Suspense :timeout="300" @pending="onPending" @resolve="onResolve" @fallback="onFallback">
  <component :is="currentView" />
  <template #fallback><Spinner /></template>
</Suspense>
```

## События: `pending`, `resolve`, `fallback`

- `pending` — вход в ожидание; `resolve` — контент `#default` дорезолвился; `fallback` — реально показан fallback.

События `pending`, `resolve` и `fallback` позволяют показывать общий индикатор, не заводя отдельный стейт на каждый компонент.

## Вложенный `Suspense` и проп `suspensible`

Поддерживается с Vue 3.3+. Без `suspensible` внутренний `<Suspense>` для внешнего выглядит синхронным компонентом: у него свой fallback, а при одновременной смене обоих динамических компонентов появляются пустые узлы и лишние циклы патча.

```vue
<Suspense>
  <component :is="DynamicAsyncOuter">
    <Suspense suspensible> <!-- обработку забирает родитель -->
      <component :is="DynamicAsyncInner" />
    </Suspense>
  </component>
  <template #fallback><PageSkeleton /></template>
</Suspense>
```

С `suspensible` вся обработка зависимостей и события уходят родителю, внутренний `Suspense` остаётся лишь границей патча.

## Комбинация с `Transition`, `KeepAlive` и `RouterView`

Порядок вложенности важен: `Transition` снаружи, `KeepAlive` внутри, `Suspense` — самый внутренний.

Схема: обязательный порядок вложенности — анимируется переход, кэшируется вид, ожидание держит внутренняя граница.

```mermaid
flowchart TD
  RV["RouterView"] --> TR["Transition mode out-in"]
  TR --> KA["KeepAlive"]
  KA --> SP["Suspense"]
  SP --> AC["async-компонент в слоте default"]
  SP --> FB["Скелетон в слоте fallback"]
```

```vue
<RouterView v-slot="{ Component }">
  <template v-if="Component">
    <Transition mode="out-in">
      <KeepAlive>
        <Suspense>
          <component :is="Component" />
          <template #fallback><RouteSkeleton /></template>
        </Suspense>
      </KeepAlive>
    </Transition>
  </template>
</RouterView>
```

Ленивые компоненты роутов (`component: () => import('./View.vue')`) — это **не** async-компоненты: они не триггерят `Suspense`. Но их потомки с `async setup()` триггерят как обычно.

## Обработка ошибок и полный пример

`Suspense` сам ошибки не ловит. Перехватывай в родителе — `onErrorCaptured` (или `errorCaptured` в Options API) видит ошибки из `setup()`, рендера, вотчеров, хуков жизненного цикла. Пример ниже — целый компонент, а не фрагмент.

```vue
<script setup lang="ts">
import { ref, onErrorCaptured } from 'vue'
import Dashboard from './Dashboard.vue'

const error = ref<Error | null>(null)

onErrorCaptured((err) => {
  error.value = err as Error
  return false // не пробрасывать выше в app.config.errorHandler
})
</script>

<template>
  <ErrorPanel v-if="error" :error="error" />
  <Suspense v-else :timeout="300">
    <Dashboard />
    <template #fallback><DashboardSkeleton /></template>
  </Suspense>
</template>
```

> [!danger] Не подменяй упавший дочерний компонент «по месту» внутри `Suspense` при SSR — это даёт hydration mismatch. Логику, которая может бросить, выноси в `setup()` родителя и оборачивай в `try/catch` дочерний рендер.

Подробнее — [[Error Handling (onErrorCaptured & app.config)]].

## Ограничения и альтернативы

- API не стабилизирован; поведение вложенных границ менялось в 3.3–3.5.
- Нет в чисто-Vapor режиме 3.6 RC; в VDOM-приложении с Vapor-компонентами работает.
- Не является data-layer'ом: он ждёт промисы `setup()`, а не «данные вообще». Дедупликация, кэш и retry — задача слоя данных.
- Один корневой узел на слот; fallback не умеет partial-состояний.
- `@vue/test-utils` дружит с `Suspense`, `@testing-library/vue` — с оговорками.

Альтернативы:

| Подход | Когда лучше |
|---|---|
| `defineAsyncComponent` с `loadingComponent`/`errorComponent` | изоляция загрузки на уровень компонента, без общей границы |
| `status`/`pending` из `useAsyncData` (Nuxt) | данные страницы, SSR-совместимо из коробки |
| Data Loaders Vue Router | загрузка данных до рендера роута, без «мигания» |
| TanStack Query / Pinia Colada | кэш, retry, инвалидация; свой loading-стейт |

Приём масштабируется на весь экран: `Dashboard` с тремя async-зависимостями внутри получает один скелетон вместо трёх спиннеров, а ошибка любого источника обрабатывается в одном месте.

## Связанное

- [[Async UI & Hydration]]
- [[defineAsyncComponent]]
- [[Top-level await]]
- [[Streaming SSR (Vue)]]
- [[Hydration Mismatches (Debugging)]]
