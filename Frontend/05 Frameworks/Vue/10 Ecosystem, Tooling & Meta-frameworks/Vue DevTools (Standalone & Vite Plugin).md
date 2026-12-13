---
type: note
tags:
  - vue/ecosystem
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vue DevTools (Standalone & Vite Plugin)

Vue DevTools — инспектор живого приложения: дерево компонентов с props и state, Pinia-сторы, маршруты, таймлайн рендеров и граф реактивных зависимостей. Работает в трёх обёртках — расширение браузера, Vite-плагин и standalone-приложение, — и все три используют один и тот же backend в приложении.

> [!info] Актуально на декабрь 2026: стабильная ветка — `@vue/devtools` / `vite-plugin-vue-devtools` **8.2.1**; ветка 9 в RC (`9.0.0-rc.6`, тег `rc`), требует Vite 8.3+ и `@vitejs/devtools` 0.9.2. Для Nuxt — `@nuxt/devtools` 4.3.0.

## Три способа запуска

| Способ | Когда | Цена |
|---|---|---|
| Расширение Chrome/Firefox | быстрый взгляд на любой сайт, включая прод | нужно ставить в браузер, не видит Node-контекст |
| Vite-плагин `vite-plugin-vue-devtools` | основной режим в разработке | только dev-сборка, добавляет бандл в dev |
| Standalone `@vue/devtools` | мобильный браузер, Safari, WebView, Tauri | нужен доступ к приложению по сети |

## Vite-плагин

```bash
npm i -D vite-plugin-vue-devtools
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig({
  plugins: [
    vue(),
    vueDevTools({
      launchEditor: 'webstorm', // клик по компоненту открывает файл в редакторе
      componentInspector: true, // Alt+клик по элементу → owning component
    }),
  ],
})
```

После старта `npm run dev` внизу страницы появляется dock с вкладками. Плагин сам поднимает WS-канал между приложением и панелью и не попадает в прод-сборку, пока не включён явно.

> [!warning] Не ставь `vite-plugin-vue-devtools@rc` в общий CI-пайплайн: v9 переехал на док Vite DevTools и требует `devtools: { apply: 'serve' }` в конфиге Vite. Ломается не сборка, а сам док — но падает обычно проверка консоли.

## Что показывают панели

| Панель | Содержимое | Типичный вопрос |
|---|---|---|
| **Components** | дерево, props, state, emits, slots, computed | «кто передал этот prop и почему он не тот» |
| **Timeline** | события рендера, обновлений, навигации, ошибок | «что произошло после клика» |
| **Graph** | реактивные зависимости выбранного компонента | «какой ref триггерит этот рендер» |
| **Router** | текущий маршрут, params, query, история | «почему компонент не перемонтировался» |
| **Pinia** | сторы, состояние, мутации, время | «кто сбросил стор» |
| **Assets / Modules** | дерево модулей и чанков | «почему этот модуль в бандле» |

Timeline пишет события, пока вкладка открыта, даже если панель свёрнута — запись нужно останавливать вручную. Для одного взаимодействия одна запись: иначе таймлайн превращается в шум.

Профилирование и метрики (Performance panel, Web Vitals, поиск дорогих обновлений) разобраны отдельно — [[Vue DevTools Profiler & Web Vitals]].

## Standalone и удалённая отладка

Standalone — отдельное приложение, которое подключается к странице по WebSocket. Нужно, когда браузер не умеет расширения (iOS Safari, Android WebView) или приложение живёт в WebView Tauri/Electron.

```bash
npx @vue/devtools      # бинарь vue-devtools: поднимает UI и ждёт подключения
```

```ts
// main.ts — только в dev
if (import.meta.env.DEV) {
  const { devtools } = await import('@vue/devtools')
  // порт по умолчанию 8098, точное значение печатает CLI
  devtools.connect('http://localhost', 8098)
}
```

Ограничение: standalone видит только то, что приложение отдаёт в devtools-канал. Если страница открыта по HTTPS или на другом устройстве, нужен доступ по сети и разрешённый origin — иначе соединение молча не установится.

## Nuxt DevTools 4

В Nuxt ставится модуль — он добавляет панель внутрь приложения, а не в браузер:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxt/devtools'],
  devtools: { enabled: true },
})
```

Nuxt DevTools 4 построен на доке Vite Devtools и знает про фреймворк больше, чем универсальный инспектор: **Pages** (карта маршрутов и layout), **Components** (включая авто-импорт), **Imports** (откуда пришёл каждый авто-импорт), **Modules** (установленные модули и их опции), **Assets**, **Storage** (живой `useStorage()` сервера), **Virtual Files** (что Nuxt сгенерировал в `.nuxt`).

> [!tip] `@nuxt/devtools` требует Vite ^8.1.5 и `@nuxt/kit` 4 или 5; Nitro v2 и v3 — опциональные peer-зависимости, используется та, что стоит в проекте.

## Отладка Vapor (3.6 RC)

Vapor-компоненты не создают VNode — у них нет инстанса в том виде, к которому привык инспектор. Практически это значит: дерево и узлы видны, но часть панелей (редактирование state, некоторые события жизненного цикла) для Vapor-регионов работает иначе, чем для VDOM. Статус меняется от rc к rc — **проверяй в release notes** своей версии, прежде чем строить на этом отладочный процесс. VDOM-часть приложения отлаживается как обычно.

## Продакшн и флаги

- `app.config.performance = true` включает маркеры `performance.measure` для Chrome Performance — только в dev, в прод не тащить.
- `__VUE_PROD_DEVTOOLS__: true` в `define` собирает devtools-хуки в прод-бандл. Нужно редко: размер и риск утечки состояния выше пользы.
- В Nuxt DevTools выключен в прод-сборке по умолчанию; `devtools: { enabled: true }` действует только в dev.

## Как это устроено

Схема: приложение отдаёт данные через devtools-хуки, дальше WS и UI — снаружи.

```mermaid
flowchart TD
  subgraph APP["Приложение (dev)"]
    VUE["Vue runtime + devtools hooks"]
    PINIA["Pinia store"]
    ROUTER["vue-router"]
  end
  VUE --> API["@vue/devtools-api"]
  PINIA --> API
  ROUTER --> API
  API -->|"WebSocket"| BE["devtools backend"]
  BE --> UI["UI: расширение, Vite или standalone"]
  UI -->|"команды: выделить, изменить state"| BE
```

Схема: одна шина данных на все три оболочки — поэтому панель в standalone умеет то же, что расширение, если соединение установлено.

```mermaid
flowchart TD
  Q{"Где живёт приложение?"} -->|"десктоп-браузер"| EXT["Расширение или Vite-плагин"]
  Q -->|"мобильный Safari"| SA["Standalone"]
  Q -->|"Nuxt"| NUXT["@nuxt/devtools: Pages, Imports"]
  EXT --> P["Components, Timeline, Graph"]
  SA --> P
  NUXT --> P
```

Выбор оболочки по среде — сами панели при этом одни и те же.

## Связанное

- [[Vue DevTools Profiler & Web Vitals]]
- [[Vite & Rolldown]]
- [[Nuxt 4 & 5]]
- [[Vapor Mode (No Virtual DOM)]]
- [[Pinia]]
