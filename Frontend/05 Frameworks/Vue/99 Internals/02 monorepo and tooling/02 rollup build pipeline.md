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

# Rollup Build Pipeline

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · rollup.config.js](https://github.com/vuejs/core/blob/v3.5.47/rollup.config.js). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **`scripts/build.js`** — координатор: для каждого пакета и формата вызывает Rollup с конфигом из `rollup.config.js`.
- **`rollup.config.js` — фабрика,** а не объект: `createConfig(format, output)` возвращает массив конфигов по списку `formats`.
- **Транспиляция TS.** В этом теге плагин esbuild получает `es2019` для server-renderer или CJS, в остальных случаях `es2016`. Минификация вынесена в отдельный шаг на SWC.
- **Флаги.** Значение `__DEV__` зависит от формата и режима сборки. Для bundler-версии проверку окружения может завершать сборщик приложения. Для готового браузерного файла существенна разница между обычной и production-сборкой.
- **Декларации.** TypeScript генерирует декларации, а Rollup и `rollup-plugin-dts` объединяют их в отдельном проходе.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant B as build.js
    participant R as Rollup
    participant P as Плагины
    participant D as dist
    B->>R: build для global, esm, cjs
    loop каждый пакет и формат
        R->>R: resolve src/index.ts
        R->>P: transform TS в JS
        P-->>R: JS после esbuild
        R->>P: замена __DEV__ и флагов
        P-->>R: оптимизированный JS
        R->>R: tree-shaking и чанки
        R->>D: .js, .mjs, .cjs
    end
```

## Ссылки на исходный код
- [scripts/build.js](https://github.com/vuejs/core/blob/v3.5.47/scripts/build.js) — точка входа для сборки всех пакетов (координатор).
- [rollup.config.js](https://github.com/vuejs/core/blob/v3.5.47/rollup.config.js) — динамическая генерация конфигураций Rollup для конкретного пакета.
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

В корневом `rollup.config.js` конфигурация не является статичным объектом. Это фабрика `createConfig`, которая генерирует массив конфигов на основе списка `formats`, переданных из CLI-аргументов.

```javascript
// Упрощенный rollup.config.js
import replace from '@rollup/plugin-replace'
import esbuild from 'rollup-plugin-esbuild'

export default packageFormats.map(format => createConfig(format, outputConfigs[format]))

function createConfig(format, output) {
  const isGlobalBuild = /global/.test(format)
  const isNodeBuild = format === 'cjs'
  const isBrowserBuild = /esm-browser/.test(format)

  return {
    input: `packages/${pkg}/src/index.ts`,
    output,
    plugins: [
      esbuild({
        target: 'es2019',
        minify: false // Минификация происходит отдельно, если нужно
      }),
      replace({
        preventAssignment: true,
        // Замена "магических" констант во время сборки
        __DEV__: isBrowserBuild ? `false` : `process.env.NODE_ENV !== 'production'`,
        __VUE_PROD_DEVTOOLS__: isBrowserBuild ? `false` : `__VUE_PROD_DEVTOOLS__`,
        __BROWSER__: isBrowserBuild
      })
    ]
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Мертвый код (Dead Code Elimination):** Использование `@rollup/plugin-replace` — ключевой механизм. Переменные вроде `__DEV__` заменяются на `true` или `false`. Затем терсер или бандлер пользователя (Vite/Webpack) при визите `if (false) { ... }` полностью удаляет этот блок (Tree-Shaking). Таким образом, отладочные предупреждения (warnings) Vue никогда не попадают в production-бандл пользователя.
- **Rollup vs Vite для ядра:** Несмотря на то, что Эван Ю создал Vite, само ядро Vue собирается Rollup. Vite — это инструмент для сборки *приложений*, а Rollup — идеальный инструмент для сборки *библиотек*.
- **Проверка типов.** Транспиляция JS, генерация деклараций и проверка типов — отдельные задачи. Маршрут команд разобран в [[04 typescript internal setup]].
