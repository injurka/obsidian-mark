---
type: internal
tags:
  - vue/internals
  - vue/internals/tooling
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Bundle Formats: ESM, CJS, IIFE

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · package.json](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/package.json). Пути в `dist` относятся к результатам локальной сборки.

## Концепция и Архитектура (Mental Model)

- **`package.json` пакета `vue`** разводит форматы полями `main` / `module` / `exports` (условия `import` / `require`, отдельный подпуть `./server-renderer`).
- **`esm-bundler`** — сырые `process.env.NODE_ENV` и `__VUE_*__`-флаги: замену и DCE выполняет сборщик пользователя.
- **`esm-browser`** — `process.env` уже подставлен константой, поэтому нужны два файла (`development` и `production`): в браузере заменять нечем.
- **`global` (IIFE)** кладёт API в `window.Vue`, **`cjs`** работает через `require` / `module.exports` для Node (SSR).
- **Dual Package Hazard:** `exports` построен так, чтобы `import` и `require` не создавали два независимых инстанса `@vue/reactivity` — иначе ломаются `provide`/`inject`.

## Визуализация (Mermaid)

```mermaid
graph LR
    SRC(Исходный код TS) --> R(Rollup)

    R --> IIFE(vue.global.js<br>IIFE - для CDN/Browser)
    R --> IIFE_PROD(vue.global.prod.js<br>Minified IIFE)

    R --> BUNDLER(vue.runtime.esm-bundler.js<br>ESM - для Vite/Webpack)
    R --> BROWSER(vue.esm-browser.js<br>ESM - для ES модулей в браузере)

    R --> CJS(vue.cjs.js<br>CommonJS - Node.js SSR)
```

## Ссылки на исходный код
- [`packages/vue/package.json`](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/package.json) — поля `main`, `module`, `exports`, определяющие резолв модулей.
- `packages/vue/dist/` — директория со сгенерированными файлами (после запуска build).
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

В `package.json` пакета `vue` используется поле `exports` (современный способ Node.js для условного экспорта), чтобы направить сборщик или среду в нужный файл:

```json
{
  "name": "vue",
  "main": "index.js",
  "module": "dist/vue.runtime.esm-bundler.js",
  "exports": {
    ".": {
      "import": {
        "node": "./index.mjs",
        "default": "./dist/vue.runtime.esm-bundler.js"
      },
      "require": "./index.js"
    },
    "./server-renderer": {
      "import": "./server-renderer/index.mjs",
      "require": "./server-renderer/index.js"
    }
  }
}
```

Рассмотрим ключевые форматы:

1. **`esm-bundler` (для Webpack/Vite/Rollup):**
   Содержит сырые проверки `process.env.NODE_ENV !== 'production'`. Сборщик пользователя (Vite) сам заменит это выражение и удалит мертвый код при production сборке.

2. **`esm-browser` (для `<script type="module">`):**
   Браузер не понимает `process.env`. В этой сборке Rollup жестко заменяет `process.env.NODE_ENV` на `'development'` или `'production'` (есть два файла).

3. **`global` (IIFE):**
   Оборачивает код в самовызывающуюся функцию (Immediately Invoked Function Expression) и кладет результат в глобальную переменную `window.Vue`. Также имеет dev и prod (minified) версии.

4. **`cjs` (CommonJS):**
   Используется `require` и `module.exports`. Предназначен исключительно для Node.js среды (в основном для Vue SSR - Server-Side Rendering).

## Оптимизации и Edge Cases (Подводные камни)

- **Tree-Shaking Флаги:** Во Vue 3 ввели глобальные флаги конфигурации (Feature Flags) во время сборки для сборщиков (bundlers), например `__VUE_OPTIONS_API__` и `__VUE_PROD_DEVTOOLS__`. Если разработчик пишет только на Composition API, он может выключить поддержку Options API в конфиге Vite/Webpack. Сборка `esm-bundler` содержит `if (__VUE_OPTIONS_API__)`, и если флаг ложный, огромный кусок кода Options API удаляется из бандла, делая вес Vue меньше.
- **Dual Package Hazard:** Node.js позволяет загружать один и тот же пакет через `require` и `import`. Если это произойдет с Vue, в памяти появится два независимых экземпляра реактивности (символы, контексты), что сломает работу `inject`/`provide` и реактивность. Поле `exports` настроено так, чтобы Node.js корректно направлял запросы и избегал изоляции инстансов.
