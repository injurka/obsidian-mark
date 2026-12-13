---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Web Components & defineCustomElement

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `useHost()`, `useShadowRoot()`, `shadowRoot: false`, `nonce`, `configureApp` — с Vue 3.5. Сам `defineCustomElement` стабилен с 3.2.

**Web Components** — нативные custom elements: тег вроде `<price-badge>`, работающий в любом приложении — React, Angular, Svelte или без фреймворка. `defineCustomElement` превращает Vue-компонент в такой тег: внутри создаётся изолированный Vue-app, шаблон рендерится в Shadow DOM, наружу торчат только props, события и слоты. Это способ отдать дизайн-систему или виджет в чужой стек, не заставляя потребителя ставить Vue-тулинг.

## defineCustomElement

```ts
// src/elements/price-badge.ts
import { defineCustomElement } from 'vue'
import PriceBadge from './PriceBadge.ce.vue'

export const PriceBadgeElement = defineCustomElement(PriceBadge, {
  shadowRoot: true, // false — рендер без Shadow DOM (3.5+)
  nonce: document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')?.content,
  configureApp(app) {
    app.config.errorHandler = (err) => console.error('[price-badge]', err)
  },
})

// повторный define с тем же именем бросит DOMException
customElements.define('price-badge', PriceBadgeElement)
```

```html
<!-- в любом приложении, без сборки Vue -->
<price-badge amount="1990" currency="RUB"></price-badge>
<script type="module" src="/elements.js"></script>
```

`defineCustomElement` принимает те же опции, что `defineComponent`, плюс свои: `styles` (массив CSS-строк для Shadow DOM), `shadowRoot`, `nonce`, `configureApp`. Возвращает класс, расширяющий `HTMLElement`; до регистрации инстанцировать его нельзя.

## SFC в режиме custom element

Обычный `.vue` выносит `<style>` в общий CSS-файл, и стили перестают попадать в Shadow DOM. Решение — суффикс `.ce.vue`: плагин инлайнит стили в `Comp.styles`, откуда их забирает `defineCustomElement`.

```ts
// vite.config.ts
import vue from '@vitejs/plugin-vue'

export default {
  plugins: [vue({ customElement: /\.ce\.vue$/ })],
}
```

```vue
<!-- src/elements/PriceBadge.ce.vue -->
<script setup lang="ts">
import { computed, useHost } from 'vue'

const props = withDefaults(defineProps<{ amount: number, currency?: string }>(), {
  currency: 'RUB',
})
const emit = defineEmits<{ select: [amount: number] }>()

const host = useHost() // сам HTMLElement <price-badge>
const label = computed(() =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: props.currency }).format(props.amount),
)

function pick() {
  emit('select', props.amount)
  host?.dispatchEvent(new CustomEvent('picked', { bubbles: true })) // нативное событие в обход Vue
}
</script>

<template>
  <button class="badge" part="badge" @click="pick">
    <slot>Купить</slot>
    <strong>{{ label }}</strong>
  </button>
</template>

<style>
.badge {
  font: inherit;
  padding: 6px 12px;
  border: 1px solid var(--badge-border, #cbd5e1);
  border-radius: 8px;
  background: var(--badge-bg, #fff);
}
</style>
```

## Shadow DOM, стили и слоты

- Стили из `.ce.vue` инжектятся в shadow root и **не текут наружу**; стили страницы внутрь тоже не проникают — кроме CSS-переменных и `::part`.
- Темизация снаружи — custom properties (`--badge-bg`) или `part="badge"` в шаблоне и `::part(badge)` у потребителя.
- Слоты нативные: `<slot>` в шаблоне, `slot="name"` в разметке. **Scoped slots не поддерживаются**, `v-slot` не работает.
- `shadowRoot: false` (3.5+) рендерит в сам элемент без изоляции: стили наследуются от страницы, `useShadowRoot()` вернёт `null`.
- `nonce` проставляется на инжектируемые `<style>` — нужен для CSP без `unsafe-inline`.

## props vs attributes

| | Property | Attribute |
|---|---|---|
| Тип | любое JS-значение | только строка |
| Установка | `el.amount = 1990`, `:amount` в шаблоне | `amount="1990"` |
| Для чего | объекты, массивы, функции | статическая разметка, SSR |
| Как обрабатывает Vue | объявленные props становятся свойствами | примитивы отражаются обратно в атрибуты |

`Boolean` и `Number` из строкового атрибута приводятся к объявленному типу: `<price-badge amount="1990" selected>` даст `1990` и `true`. Если свойство поставить до `customElements.define`, значение применится после upgrade — это спецификация custom elements, а не Vue.

## События

Всё из `emits` диспатчится как нативный `CustomEvent` на элементе, аргументы попадают в `detail` **массивом**:

```ts
emit('select', 1990) // внутри компонента

// снаружи
document.querySelector('price-badge')?.addEventListener('select', (event) => {
  const [amount] = (event as CustomEvent<[number]>).detail
  console.log(amount)
})
```

В Vue-хосте работает `@select="onSelect"`, но имя события должно быть в kebab-case: в атрибутах регистр не различается, и `@priceChange` станет `pricechange`.

## useHost, useShadowRoot и $host

```ts
import { onMounted, useHost, useShadowRoot } from 'vue'

const host = useHost() // HTMLElement | null
const shadow = useShadowRoot() // ShadowRoot | null

onMounted(() => {
  host?.setAttribute('data-ready', '')
  shadow?.querySelector('button')?.focus() // доступ к своим узлам
})
```

`useHost()` нужен для `getBoundingClientRect()`, ARIA-атрибутов, нативных событий и внешних библиотек. `useShadowRoot()` — для запросов к своим узлам, когда `ref` неудобен. В Options API то же самое — `this.$host`. Вне custom element оба вернут `null`.

## configureApp

Каждый custom element — **свой Vue-app**, поэтому плагины ставятся в каждом экземпляре:

```ts
defineCustomElement(PriceBadge, {
  configureApp(app) {
    app.use(i18n) // своя i18n-инстанция на элемент
    app.provide(themeKey, theme)
    app.config.errorHandler = (err, _instance, info) => reportError(err, info)
  },
})
```

## Интеграция в чужое приложение

```html
<price-badge amount="4990" currency="USD">
  <span slot="hint">Доставка завтра</span>
</price-badge>
```

Из React или vanilla props ставятся свойствами (`el.amount = 4990`), а `select` слушается обычным `addEventListener` с очисткой в `useEffect`/`disconnectedCallback`. Если хост — тоже Vue, скажи компилятору не искать такой компонент:

```ts
vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.includes('-') } } })
```

Иначе в консоли появится `Failed to resolve component: price-badge`.

Схема: путь от SFC до живого элемента в чужом DOM — где создаётся Vue-app и когда он уничтожается.

```mermaid
flowchart TD
  A["PriceBadge.ce.vue"] --> B["defineCustomElement(Comp, opts)"]
  B --> C["customElements.define('price-badge')"]
  C --> D["Браузер: upgrade тега"]
  D --> E["connectedCallback"]
  E --> F["createApp(Comp).mount(shadowRoot)"]
  F --> G["props через свойства элемента"]
  F --> H["emit в CustomEvent detail"]
  F -->|"размонтирование"| I["disconnectedCallback"]
  I --> J{"ещё в документе?"}
  J -->|да| K["это move, instance сохранён"]
  J -->|нет| L["unmount после microtask"]
```

## Ограничения

- **provide/inject** работает только между Vue-custom-elements: элемент не видит `provide` хостового приложения, а хост — `provide` элемента.
- **Scoped slots** и `v-slot` не поддерживаются — только нативный `slot="name"`.
- **Плагины** ставятся в `configureApp` каждого элемента; на сотне виджетов это заметная цена.
- **Размер**: базовый рантайм Vue ~16 КБ. Для одного элемента дорого, для библиотеки компонентов оправдано; в Vue-хосте `vue` лучше вынести в external.
- **SSR**: custom elements не рендерятся на сервере, только клиентский рендер или ленивое подключение.

> [!tip] Если виджет нужен только внутри Vue-приложения — не превращай его в custom element: `defineCustomElement` оправдан на границе стека.

## Связанное

- [[Fallthrough Attributes & $attrs]] — как атрибуты и классы попадают на корневой элемент.
- [[Component Events & Emits]] — контракт `emits`, из которого рождаются `CustomEvent`.
- [[Slots & Scoped Slots]] — почему scoped slots не переживают границу Shadow DOM.
- [[Provide & Inject]] — контекст, который не проходит через custom element.
- [[Micro-frontends with Vue]] — Web Components как контракт между приложениями.
