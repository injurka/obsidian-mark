---
type: note
tags:
  - vue/async
level: senior
status: experimental
verified: 2026-12-13
vue_version: "3.5.47"
---

# Islands Architecture (Vue)

Острова — это страница из статического HTML, в которую вкраплены отдельные интерактивные участки. Каждый остров гидрируется сам по себе, остальная разметка остаётся «мёртвым» HTML без JS.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Nuxt 4.7.1. Острова в Nuxt (`componentIslands`, `.server.vue`) **экспериментальны**; Astro-острова и ручной multi-app монтаж — обычная практика без флагов.

Схема: страница-острова — статический HTML плюс изолированные приложения на якорях, каждое со своим JS.

```mermaid
flowchart TD
  S["Сервер"] --> H["HTML страницы"]
  H --> ST["Шапка, текст, футер без JS"]
  H --> A1["Якорь data-island"]
  H --> A2["NuxtIsland с name и props"]
  A1 --> M1["createApp компонента на якорь"]
  A2 --> E["Запрос на island-эндпоинт"]
  E --> M2["Изолированное приложение на сервере"]
  M1 --> I1["Свой scope и errorHandler"]
  M2 --> I2["Пропсы в GET, кэш ответа"]
  I1 --> R["Интерактивный участок"]
  I2 --> R
```

## Идея

```text
+------------------------------------------+
| статический HTML (без JS)                |
|  [ остров: Поиск ]   [ остров: Корзина ] |
| текст, картинки, футер                    |
+------------------------------------------+
```

Сервер отдаёт готовую разметку. Для каждого острова в HTML лежит якорь (элемент + сериализованные пропсы), и только эти участки получают свой JS. Шапка, текст, футер — без JS вообще.

## Отличия от SSR и SPA

| | SPA (CSR) | SSR + полная гидрация | Острова |
|---|---|---|---|
| Первый HTML | пустой шелл | полная разметка | полная разметка |
| JS на странице | весь бандл приложения | весь бандл (гидрация всего дерева) | только код островов |
| Гранулярность интерактива | всё приложение | всё приложение | отдельный участок |
| Общее состояние между участками | есть | есть | обычно нет (острова изолированы) |
| Сложность | низкая | средняя | высокая: несколько приложений на странице |
| Кэширование HTML | нет смысла | возможно, но персонализация мешает | идеальное: HTML одинаков для всех |

## Partial hydration

Ключевое понятие: гидрация не всего дерева, а только его интерактивных поддеревьев. В Vue это делается тремя способами:

1. **Изоляция приложений** — каждый остров монтируется отдельным `createApp`.
2. **Ленивая гидрация** — компонент гидрируется по видимости/простою/вводу (см. [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]) — это «лёгкая» версия той же идеи внутри одного приложения.
3. **Серверные компоненты** — участок рендерится на сервере и вообще не имеет клиентского кода (см. [[Server Components (Vue RSC Experimental)]]).

## Nuxt: server components и острова

Включается автоматически: `experimental.componentIslands` по умолчанию `'auto'` — фича активируется, как только в проекте появляется `.server.vue` или остров.

```bash
app/
└── components/
    ├── HighlightedMarkdown.server.vue   # standalone server component
    └── islands/
        └── CartBadge.vue                # зарегистрирован как остров
```

```vue
<!-- pages/index.vue -->
<template>
  <div>
    <!-- рендерится на сервере; markdown-парсер не попадает в клиентский бандл -->
    <HighlightedMarkdown markdown="# Заголовок" />

    <!-- остров из components/islands/CartBadge.vue -->
    <NuxtIsland name="CartBadge" :props="{ count: 3 }" lazy>
      <template #fallback><span class="badge">—</span></template>
    </NuxtIsland>
  </div>
</template>
```

Как это работает внутри:

- `<NuxtIsland>` делает запрос на отдельный island-эндпоинт;
- сервер создаёт **новое изолированное Vue-приложение** только для этого компонента;
- пропсы сериализуются и передаются **GET-параметрами** — ответ кэшируется, но пропсы видны в логах/CDN;
- остров не видит `provide`/`inject`, Pinia и `useState` страницы; `useRoute()` внутри отражает запрос острова, а не страницы;
- смена пропсов = новый сетевой запрос и перерендер HTML на месте.

Опции островов:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  experimental: {
    componentIslands: {
      selectiveClient: true, // включает атрибут nuxt-client
      remoteIsland: false,
    },
  },
})
```

`nuxt-client` внутри серверного компонента помечает вложенный компонент как гидрируемый на клиенте:

```vue
<!-- CartBadge.vue (остров) -->
<script setup lang="ts">
defineProps<{ count: number; productId: string }>()
</script>

<template>
  <div>
    <span>В корзине: {{ count }}</span>
    <AddToCartButton nuxt-client :product-id="productId" />
  </div>
</template>
```

> [!warning] Остров должен иметь **один корневой элемент** — HTML-комментарии тоже считаются узлами. Ограничения шире: нет `v-on`/`v-model` на серверных компонентах, функции и классы в пропсах запрещены (ошибки `NUXT_B3014`/`NUXT_B3015`).

## Острова без Nuxt

**Astro** — самый прямой путь: Vue-компоненты монтируются как острова с директивами гидрации.

```astro
---
import Counter from '../components/Counter.vue'
import Chart from '../components/Chart.vue'
---
<Counter client:load />      <!-- сразу -->
<Chart client:visible />     <!-- при появлении во вьюпорте -->
```

**Ручной вариант**: серверный шаблон рендерит якоря, клиентский скрипт монтирует в каждый свой мини-апп.

```ts
// client/islands.ts
import { createApp } from 'vue'
import Counter from './Counter.vue'
import Tabs from './Tabs.vue'

const registry = { counter: Counter, tabs: Tabs }

for (const el of document.querySelectorAll<HTMLElement>('[data-island]')) {
  const name = el.dataset.island as keyof typeof registry
  const props = JSON.parse(el.dataset.props ?? '{}')
  // каждое приложение независимо: свой scope, свой errorHandler
  createApp(registry[name], props).mount(el)
}
```

```html
<div data-island="counter" data-props='{"start":3}'></div>
```

Механика та же, что у `<NuxtIsland>` — своё приложение на каждый якорь, — только без серверного эндпоинта и кэша: пропсы приходят из HTML, а не запросом.

## Стоимость и когда выгодно

| Выгодно | Не выгодно |
|---|---|
| Контентные страницы: документация, блог, маркетинг | Приложение с плотным интерактивом (редактор, дашборд) |
| Тяжёлые зависимости на сервере (markdown, подсветка, i18n-словари) | Много связанных виджетов, которым нужен общий стейт |
| HTML кэшируется на CDN целиком | Персонализированные страницы, где остров зависит от сессии страницы |
| Медленные устройства и слабая сеть | Команда без опыта: отладка N приложений дороже |

Цена архитектуры: несколько Vue-приложений на странице (память, дублирование рантайма), отсутствие общего состояния, сетевой round-trip на каждый остров и усложнённый дебаг. Выигрыш — почти нулевой JS и лучший TTI на контентных страницах.

## Связанное

- [[Server Components (Vue RSC Experimental)]]
- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]
- [[Server-Side Rendering (SSR)]]
- [[Async UI & Hydration]]
- [[Nuxt 4 & 5]]
