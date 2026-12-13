---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Micro-frontends with Vue

Микрофронтенды — это разбиение одного пользовательского интерфейса на приложения, которые можно деплоить независимо и собирать в общий шелл. Цель организационная: несколько команд выпускают свои части, не блокируя друг друга. Технически это всегда компромисс: дублирование рантайма, версии, стили и общий роутинг.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue Router 5.7.1, Pinia 4.1.0. `@module-federation/vite` 1.26.0 (MF 2.x), `@module-federation/enhanced` 2.9.7, single-spa 6.0.3. `defineCustomElement` в 3.5 получил `useHost`, `useShadowRoot` и `shadowRoot: false`.

## Когда это нужно

- несколько команд владеют разными разделами и релизят по своему графику;
- надо постепенно заменить legacy-приложение, не переписывая всё сразу;
- разные части продукта написаны на разных фреймворках (или Vue 2 и Vue 3);
- есть shell-команда, готовая владеть контрактами, роутингом и дизайн-токенами.

Для одного SPA на 20 экранов микрофронтенды почти всегда дороже, чем монорепозиторий и обычное разделение по слоям.

## Варианты

| Подход | Изоляция | Шаринг кода | Сложность | Когда выбирать |
|---|---|---|---|---|
| Module Federation | модульная, общий рантайм | `shared`-модули, singleton | высокая | независимые SPA на одном стеке |
| iframe | полная: DOM, CSS, JS | `postMessage` для cross-origin | низкая | legacy, чужой стек, жёсткая изоляция |
| Web Components | Shadow DOM и кастомные элементы | props, events, CSS-переменные | средняя | виджеты в разных приложениях |
| single-spa | приложения монтируются в общий DOM | import maps, общие зависимости | высокая | много приложений и фреймворков |

## Общий шелл

Шелл (host) владеет тем, что должно быть единым: layout, авторизация, верхнеуровневый роутинг, дизайн-токены, обработка ошибок, аналитика. Remote-приложения владеют своими страницами и не рисуют глобальную шапку.

Контракт между шеллом и remote:

- точка входа (`remoteEntry.js`) и имя модуля;
- экспортируемый компонент или `mount/unmount` для single-spa;
- базовый путь и способ навигации;
- события и общие сервисы (auth, analytics, i18n);
- версия контракта и политика обратной совместимости.

## Шаринг Vue, Pinia и Router

Главное правило: **в браузере должен быть один экземпляр Vue**. Два рантайма ломают `provide/inject`, глобальные компоненты, плагины и реактивность между приложениями.

```ts
// vite.config.ts remote-приложения
federation({
  name: 'catalog',
  filename: 'remoteEntry.js',
  exposes: { './ProductPage': './src/pages/ProductPage.vue' },
  shared: {
    vue: { singleton: true, requiredVersion: '^3.5.0' },
    'vue-router': { singleton: true },
    pinia: { singleton: true },
  },
})
```

- **Vue** — `singleton: true`; версии шелла и remote должны быть совместимы по semver, иначе MF загрузит вторую копию.
- **Vue Router** — обычно один роутер в шелле. Remote экспортирует компоненты страниц, а не свой `createRouter`; иначе два history-менеджера конфликтуют за URL.
- **Pinia** — инстанс создаётся в шелле и передаётся в `app.use(pinia)` каждого remote. Стор, созданный в другой копии Pinia, не виден остальным.
- **CSS** — общие токены через CSS-переменные; никаких глобальных ресетов в remote.

## Изоляция стилей

| Способ | Что изолирует | Цена |
|---|---|---|
| `scoped` в SFC | селекторы компонента | глобальные стили и ресеты всё равно протекают |
| CSS `@layer` | порядок каскада | нужна дисциплина слоёв во всех приложениях |
| Префикс классов | коллизии имён | ручное соглашение, легко забыть |
| Shadow DOM (`defineCustomElement`) | DOM и CSS полностью | сложнее темы, фокус, Teleport, формы |

Практика: шелл задаёт `:root` с дизайн-токенами и `@layer reset, base, components, utilities`, remote использует только свои слои и не импортирует глобальный reset. Для виджетов в чужом приложении Shadow DOM оправдан, для целой страницы — часто мешает.

## Деплой

- Каждый remote собирается и деплоится отдельно; шелл не пересобирается при его релизе.
- `remoteEntry.js` отдаётся с `Cache-Control: no-cache`, хэшированные чанки — с `immutable`.
- URL remote зависит от окружения: конфиг шелла, а не хардкод в коде.
- Нужны контрактные тесты и smoke-E2E шелла против последних версий remote.
- Откат remote — отдельная операция; шелл должен пережить недоступность remote (fallback и таймаут).

## Пример Vite Module Federation

```ts
// vite.config.ts шелла
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { federation } from '@module-federation/vite'

export default defineConfig({
  plugins: [
    vue(),
    federation({
      name: 'shell',
      remotes: {
        catalog: {
          type: 'module',
          name: 'catalog',
          entry: 'https://cdn.example.com/catalog/remoteEntry.js',
        },
      },
      shared: {
        vue: { singleton: true },
        'vue-router': { singleton: true },
        pinia: { singleton: true },
      },
    }),
  ],
})
```

```ts
// vite.config.ts remote
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { federation } from '@module-federation/vite'

export default defineConfig({
  plugins: [
    vue(),
    federation({
      name: 'catalog',
      filename: 'remoteEntry.js',
      exposes: { './ProductPage': './src/pages/ProductPage.vue' },
      shared: {
        vue: { singleton: true },
        'vue-router': { singleton: true },
        pinia: { singleton: true },
      },
    }),
  ],
})
```

Шелл загружает remote лениво:

```ts
import { defineAsyncComponent } from 'vue'

const ProductPage = defineAsyncComponent(() => import('catalog/ProductPage'))
```

TypeScript не знает про удалённый модуль — добавьте декларацию:

```ts
// src/types/remotes.d.ts
declare module 'catalog/ProductPage' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{ productId: string }>
  export default component
}
```

## Риски

| Риск | Проявление | Мера |
|---|---|---|
| Две копии Vue | «inject не работает», странные ошибки реактивности | `singleton`, проверка версий в CI |
| Version skew | шелл обновил контракт, remote ещё старый | semver, contract tests, канареечный деплой |
| Общее состояние | remote пишет в стор шелла и ломает его | явный API, события, запрет прямых мутаций |
| Роутинг | два history, потеря deep link | один роутер в шелле, remote — компоненты |
| Стили | глобальный reset remote ломает шелл | `@layer`, префиксы, Shadow DOM для виджетов |
| Ошибки | непонятно, чей remote упал | имя remote в ошибке и в Sentry-теге |
| Безопасность | шелл исполняет чужой код с CDN | доверенные источники, SRI/CSP, ревью контракта |

Схема: шелл владеет каркасом, remote — страницами, общий рантайм один на всех.

```mermaid
flowchart TD
  U["Пользователь"] --> H["Shell: layout, auth, router"]
  H --> C["Remote catalog"]
  H --> K["Remote checkout"]
  C --> S["Shared: vue, vue-router, pinia"]
  K --> S
  H --> S
  C --> A["API"]
  K --> A
  H --> M["Sentry, analytics"]
```

## Связанное

- [[Web Components & defineCustomElement]]
- [[Code Splitting & Chunking]]
- [[Application Architecture]]
- [[Monorepo (pnpm workspace, Turborepo)]]
- [[Security: XSS, CSRF & CSP]]
