---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Internationalization (vue-i18n)

Интернационализация — это три уровня: словари и API переводов (`vue-i18n`), форматирование по стандарту (`Intl.*`) и маршрутизация локалей (Nuxt). Ошибка новичка — считать i18n подстановкой строк: плюрализация, падежи, формат дат и `<html lang>` — части одного механизма.

> [!info] Актуально на декабрь 2026: `vue-i18n` 11.5.0 (latest), ветка 12 — alpha (Legacy API mode удаляется, `tc()`/`$tc()` удалены уже в 11). `@nuxtjs/i18n` 10.8.0, `@intlify/unplugin-vue-i18n` 11.2.9, Vue 3.5.47.

## Установка и setup

Composition API mode (`legacy: false`) — единственный путь без deprecated-кода; экземпляр создаётся один раз и ставится плагином.

```ts
// src/i18n/index.ts
import { createI18n } from 'vue-i18n'
import ru from './locales/ru.json'
export const SUPPORTED_LOCALES = ['ru', 'en', 'de'] as const
export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

export const i18n = createI18n({
  legacy: false,
  locale: 'ru',
  fallbackLocale: 'en',
  messages: { ru },
})
```

Дальше — `createApp(App).use(i18n).mount('#app')`.

## useI18n в компоненте

`useI18n()` без аргументов даёт локальный скоуп компонента (свои `messages`), `{ useScope: 'global' }` — общие словари. В `<script setup>` работай с `t`, `n`, `d`, `locale`: типы и автодополнение есть только у функций, у `$t` в шаблоне — нет.

```vue
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
const { t, n, d, locale } = useI18n({ useScope: 'global' })
</script>

<template>
  <p>{{ t('cart.items', { count: 3 }, 3) }}</p>
  <p>{{ n(1299.9) }} · {{ d(new Date()) }} · {{ locale }}</p>
</template>
```

## Словари и lazy-loading

Словари — JSON по локалям. Держать все языки в основном бандле бессмысленно: пользователь читает один. Загружай по требованию через динамический `import()` и `setLocaleMessage()`.

```ts
// src/i18n/load-locale.ts
import { i18n, type AppLocale } from './index'

const loaded = new Set<AppLocale>(['ru'])

export async function loadLocale(locale: AppLocale): Promise<void> {
  if (loaded.has(locale)) return
  const messages = await import(`./locales/${locale}.json`) // отдельный чанк на локаль
  i18n.global.setLocaleMessage(locale, messages.default)
  loaded.add(locale)
}
```

> [!tip] Precompile словарей
> `@intlify/unplugin-vue-i18n` компилирует сообщения на этапе сборки (`include` → `locales/**`), убирая парсинг в рантайме; в Nuxt это делает `@nuxtjs/i18n`.

## Плюрализация: Intl.PluralRules

В русском четыре категории (`one`, `few`, `many`, `other`), в английском две, в арабском шесть: хардкод «1 товар / 2 товара / 5 товаров» ломается на 21 и 1.5. `vue-i18n` использует `Intl.PluralRules` под капотом.

```json
{
  "cart": {
    "items": "Товар | Товара | Товаров",
    "forms": { "one": "товар", "few": "товара", "many": "товаров", "other": "товара" }
  }
}
```

Формы через `|` подходят, когда порядок форм в языке стабилен. Если словарь приходит из CMS с явными категориями — вызывай `Intl.PluralRules` напрямую:

```ts
const rules = new Intl.PluralRules(locale.value)
const label = (count: number) => t(`cart.forms.${rules.select(count)}`)
```

## Даты, числа, валюта: Intl

`n()` и `d()` — обёртки над `Intl.NumberFormat` и `Intl.DateTimeFormat` с форматами из конфига: опции не размазываются по компонентам.

```ts
// фрагмент опций createI18n
numberFormats: {
  ru: { currency: { style: 'currency', currency: 'RUB' } },
  de: { currency: { style: 'currency', currency: 'EUR' } },
},
datetimeFormats: {
  ru: { short: { year: 'numeric', month: '2-digit', day: '2-digit' } },
  de: { short: { year: 'numeric', month: 'short', day: 'numeric' } },
},
```

Вне компонента (утилиты, сторы) бери нативный `Intl`: `new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date)`, `new Intl.NumberFormat(locale, { style: 'percent' }).format(0.42)`.

> [!warning] Не форматируй вручную
> `toLocaleString()` без локали и `toFixed()` для денег дают разный результат на клиенте и сервере — это ещё и hydration mismatch в SSR.

## Смена локали и document.lang

Смена локали — три шага: загрузить словарь, переключить `locale`, обновить `<html lang>` (от него зависят произношение скринридера и переносы). Выбор сохраняется в cookie, чтобы SSR сразу отдал нужный язык.

```vue
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SUPPORTED_LOCALES, type AppLocale } from '@/i18n'
import { loadLocale } from '@/i18n/load-locale'

const { locale } = useI18n({ useScope: 'global' })

async function switchLocale(next: AppLocale) {
  await loadLocale(next) // сначала словарь, потом переключение
  locale.value = next
  document.documentElement.lang = next
  document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax` // чтобы SSR знал язык
}
</script>

<template>
  <select :value="locale" @change="switchLocale(($event.target as HTMLSelectElement).value as AppLocale)">
    <option v-for="code in SUPPORTED_LOCALES" :key="code">{{ code }}</option>
  </select>
</template>
```

В SSR `document` на сервере недоступен: `lang` выставляется через head-менеджер, а `locale` берётся из cookie запроса до рендера.

## SSR и Nuxt (@nuxtjs/i18n 10.8)

В Nuxt модуль закрывает определение локали, префиксы в URL, lazy-загрузку и SEO (`hreflang`, `og:locale`).

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n'],
  i18n: {
    defaultLocale: 'ru',
    strategy: 'prefix_except_default', // /about и /de/about
    locales: [
      { code: 'ru', language: 'ru-RU', file: 'ru.json' },
      { code: 'de', language: 'de-DE', file: 'de.json' },
    ],
    detectBrowserLanguage: { useCookie: true, cookieKey: 'locale' },
  },
})
```

Стратегии: `no_prefix`, `prefix` (префикс у всех), `prefix_except_default` (дефолтная без префикса), `prefix_and_default`. Для публичного сайта с SEO обычно `prefix_except_default`.

В компонентах: `const { t } = useI18n()`, ссылки — через `useLocalePath()`, переключение — `await setLocale('de')` (обновляет URL, cookie и `<html lang>` разом).

## Типизация ключей

Без типов опечатка в ключе всплывает только в консоли в рантайме. Минимальный вариант — augmentation модуля `vue-i18n`:

```ts
// src/i18n/messages.d.ts
declare module 'vue-i18n' {
  export interface DefineLocaleMessage {
    nav: { about: string; contacts: string }
    cart: { items: string; forms: Record<'one' | 'few' | 'many' | 'other', string> }
  }
}
```

После этого `t('nav.abuot')` — ошибка компиляции, а `vue-tsc` в CI ловит рассинхрон раньше QA. Альтернатива — генерация декларации из `ru.json` в `prebuild`; главное, чтобы источник типов был один.

Схема: порядок загрузки словаря и переключения локали — словарь всегда загружается до смены `locale`, иначе первый рендер покажет ключи.

```mermaid
sequenceDiagram
  participant U as Пользователь
  participant C as LocaleSwitcher
  participant L as loadLocale
  participant I as i18n.global
  participant D as DOM
  U->>C: выбор de
  C->>L: loadLocale de
  L->>I: import de.json и setLocaleMessage
  C->>I: locale.value = de
  I-->>C: реактивный пересчёт t
  C->>D: document.documentElement.lang = de
```

## Связанное

- [[Nuxt 4 & 5]] — модули, `useHead` и серверный рендеринг локалей.
- [[Nuxt File-Based Routing]] — как локали превращаются в префиксы маршрутов.
- [[TypeScript with Vue]] — module augmentation для типизации ключей.
- [[Server-Side Rendering (SSR)]] — почему форматирование дат ломает гидрацию.
- [[Accessibility (a11y) & vue-a11y]] — `lang` и озвучивание смены языка.
