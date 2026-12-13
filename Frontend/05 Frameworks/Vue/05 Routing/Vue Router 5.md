---
type: note
tags:
  - vue/router
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Vue Router 4
  - Vue Router
---

# Vue Router 5 (и 4.x)

> [!info] Актуально на декабрь 2026: `vue-router` 5.7.1 (stable), последняя версия ветки 4.x — 4.6.5. Заметка названа по историческому имени файла, но описывает обе ветки: v4 ещё живёт в проектах, v5 — текущая.

Vue Router — официальный роутер Vue: сопоставляет URL с компонентами, держит историю навигации, отдаёт текущий маршрут как реактивные данные и даёт точки перехвата (гарды). Его используют все, включая Nuxt.

## Эволюция: v3 → v4 → v5

Схема: три поколения API бок о бок — что именно менялось в создании роутера, доступе к маршруту и catch-all, и что переехало в ядро в v5.

```mermaid
flowchart LR
    subgraph V3["v3, Vue 2"]
        A1["new VueRouter с опцией mode"]
        A2["currentRoute как объект"]
        A3["catch-all '*'"]
    end
    subgraph V4["v4, Vue 3"]
        B1["createRouter и фабрики history"]
        B2["currentRoute как ComputedRef"]
        B3["catch-all /:pathMatch(.*)*"]
    end
    subgraph V5["v5, Vue 3.5+"]
        C1["createRouter плюс vue-router/vite"]
        C2["типы из файлов, definePage"]
        C3["next() deprecated, return-стиль"]
    end
    A1 --> B1
    B1 --> C1
```

| | v3 (Vue 2) | v4 (Vue 3) | v5 (Vue 3.5+) |
|---|---|---|---|
| Создание | `new VueRouter({ mode })` | `createRouter({ history })` | `createRouter()` + встроенный файловый роутинг |
| Режим | строка `mode: 'history' \| 'hash' \| 'abstract'` | фабрики `createWebHistory()`, `createWebHashHistory()`, `createMemoryHistory()` | без изменений |
| Текущий маршрут | `router.currentRoute` (объект) | `router.currentRoute` — `ComputedRef` | без изменений |
| Composition API | нет | `useRoute()`, `useRouter()`, `useLink()` | без изменений |
| Catch-all | `'*'` | `'/:pathMatch(.*)*'` | без изменений |
| Готовность | `router.onReady(cb)` | `router.isReady()` (Promise) | без изменений |
| Файловый роутинг | нет | отдельный `unplugin-vue-router` | **влит в ядро** (`vue-router/vite`) |
| Типизированные маршруты | нет | вручную через `RouteNamedMap` | из коробки из файлов |
| Data Loaders | нет | нет | `vue-router/experimental` |

Vue Router 4 — переписывание под Vue 3: вместо класса с `mode` появился `history`-объект, навигация стала асинхронной всегда, а `RouterView`/`RouterLink` получили слот-API вместо пропов `tag`, `event`, `append`, `exact`.

## Что даёт v5

Vue Router 5 — **переходный релиз**. Главное: unplugin-vue-router больше не отдельный пакет, файловый роутинг и типы из файлов входят в ядро.

- **Файловый роутинг**: папка `src/pages`, соглашения `[id].vue`, `[[id]].vue`, `(group)/`, `index@sidebar.vue`, `definePage()`.
- **Типизированные маршруты и параметры**: генерируется `typed-router.d.ts`, работает автодополнение `name`, `params`, `query`.
- **Кастомные парсеры параметров** + Standard Schema (Zod/Valibot) — экспериментально, требует experimental-резолвера.
- **Data Loaders**: `defineBasicLoader()`, `defineColadaLoader()` — загрузка данных до подтверждения навигации.
- `next()` в гардах **deprecated с 5.0.3** (см. [[Navigation Guards]]).
- Экспериментальное: typed query params, `createDynamicResolver`, `createNavigationHistory`, page tree builder.

> [!warning] Для проектов на v4 без unplugin-vue-router **breaking changes нет** — обновление зависимости и всё. Единственное исключение: iife-сборка больше не содержит `@vue/devtools-api`. Vue Router 6 будет ESM-only и удалит deprecated API; v5 даёт время подготовиться.

## Установка

```bash
# v5 — текущая
pnpm add vue-router

# остаться на v4 (legacy-проект)
pnpm add vue-router@4.6.5
```

Отдельного пакета `@types` не нужно — типы внутри.

## Базовое подключение

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import Home from '@/views/Home.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: Home },
    {
      path: '/users/:id',
      name: 'user',
      // ленивая загрузка: чанк запросится при первом входе
      component: () => import('@/views/UserDetails.vue'),
    },
  ],
})
```

```ts
// src/main.ts
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'

createApp(App).use(router).mount('#app')
```

Подробности опций и порядок плагинов — [[Router Setup & createRouter]].

## RouterView и RouterLink

```vue
<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <nav>
    <!-- RouterLink рендерит <a>, не перезагружая страницу -->
    <RouterLink to="/">Главная</RouterLink>
    <RouterLink :to="{ name: 'user', params: { id: 42 } }">Профиль</RouterLink>
  </nav>

  <!-- сюда рендерится совпавший компонент -->
  <RouterView />
</template>
```

`RouterLink` получает активные классы `router-link-active` (совпал record и params, включая родителей) и `router-link-exact-active` (точное совпадение). Переопределяются пропами `activeClass` / `exactActiveClass` или глобально опциями `linkActiveClass` / `linkExactActiveClass`.

`RouterView` умеет больше через слот:

```vue
<RouterView v-slot="{ Component }">
  <Transition name="fade" mode="out-in">
    <KeepAlive>
      <component :is="Component" />
    </KeepAlive>
  </Transition>
</RouterView>
```

> [!tip] `KeepAlive` и `Transition` кладутся **внутрь** слота `RouterView`, иначе кэшироваться будет сам `RouterView`, а не страницы. Это изменение относительно v3, где они оборачивали `<router-view>` снаружи.

## useRoute и useRouter

```ts
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()   // реактивный текущий маршрут
const router = useRouter() // инстанс для навигации

const id = computed(() => route.params.id)
const title = computed(() => route.meta.title as string)

async function openNext() {
  await router.push({ name: 'user', params: { id: Number(id.value) + 1 } })
}
```

`route` — `RouteLocationNormalizedLoaded`: `path`, `fullPath`, `params`, `query`, `hash`, `name`, `meta`, `matched`, `redirectedFrom`. `params` и `query` — строки (или массивы строк), поэтому числа приводятся вручную.

## Таблица «v4 vs v5»

| Возможность | v4 | v5 |
|---|---|---|
| Файловый роутинг | `unplugin-vue-router` отдельно | встроен: `vue-router/vite`, `vue-router/unplugin` |
| Импорт data loaders | `unplugin-vue-router/data-loaders/*` | `vue-router/experimental`, `.../pinia-colada` |
| Типы маршрутов | вручную `RouteNamedMap` или плагин | генерируются в `typed-router.d.ts` |
| `definePage()` / `<route>` block | только с unplugin | штатно |
| Парсеры параметров | нет | `defineParamParser()`, `int`/`bool`/`string` (экспериментально) |
| `next()` в гардах | норма | deprecated с 5.0.3 → return-стиль |
| Breaking changes при апгрейде | — | нет, если не было unplugin |

## Миграция

**С v4 без unplugin** — ничего делать не нужно:

```bash
pnpm update vue-router@5
```

**С unplugin-vue-router** — миграция в основном про пути импортов:

```ts
import VueRouter from 'unplugin-vue-router/vite'          // ❌ было
import VueRouter from 'vue-router/vite'                   // ✅ стало

import { defineBasicLoader } from 'unplugin-vue-router/data-loaders/basic' // ❌
import { defineBasicLoader } from 'vue-router/experimental'                // ✅
```

Плюс: `dts` генерацию переносят в `src/route-map.d.ts`, из `tsconfig.json` убирают `unplugin-vue-router/client`, Volar-плагины меняют на `vue-router/volar/sfc-typed-router` и `vue-router/volar/sfc-route-blocks`.

**С v3 на v4** (если проект ещё на Vue 2) — основные разрывы:

- `new Router({ mode })` → `createRouter({ history: createWebHistory() })`;
- опция `base` переехала в аргумент фабрики: `createWebHistory('/app/')`;
- удалены `'*'`-маршруты → `'/:pathMatch(.*)*'`;
- `router.currentRoute` стал `ref` (в `<script setup>` — `route.value`);
- удалены `router.app`, `router.match`, `getMatchedComponents()`, `pathToRegexpOptions`;
- `append`, `event`, `tag`, `exact` у `RouterLink` удалены, вместо них слот и `custom`;
- все навигации асинхронны: `push()` возвращает Promise.

## Ссылки

- Руководство: https://router.vuejs.org/
- Миграция на v5: https://router.vuejs.org/guide/migration/v4-to-v5.html
- Файловый роутинг: https://router.vuejs.org/file-based-routing/
- Исходники: https://github.com/vuejs/router

## Карта раздела

[[MOC 05 Routing]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

## Связанное

- [[Router Setup & createRouter]]
- [[Navigation Guards]]
- [[Typed Routes (unplugin-vue-router)]]
- [[Nuxt File-Based Routing]]
- [[Nuxt 4 & 5]]
