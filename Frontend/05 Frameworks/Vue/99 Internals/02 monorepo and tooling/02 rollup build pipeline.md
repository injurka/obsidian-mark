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
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **`scripts/build.js`** — координатор: для каждого пакета и формата вызывает Rollup с конфигом из `rollup.config.js`.
- **`rollup.config.js` — фабрика,** а не объект: `createConfig(format, output)` возвращает массив конфигов по списку `formats`.
- **Транспиляция TS** — `rollup-plugin-esbuild` (`target: 'es2019'`, `minify: false`); замена констант — `@rollup/plugin-replace` (`__DEV__`, `__VUE_PROD_DEVTOOLS__`, `__BROWSER__`).
- **Значения флагов зависят от формата:** в `esm-browser` `__DEV__: false`, в `esm-bundler` — `process.env.NODE_ENV !== 'production'` (замену делает сборщик пользователя).
- **`.d.ts` генерируются отдельно:** `tsc --emitDeclarationOnly` + API Extractor (сворачивание типов в один файл, вырезание `@internal`).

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
- `scripts/build.js` — точка входа для сборки всех пакетов (координатор).
- `rollup.config.js` — динамическая генерация конфигураций Rollup для конкретного пакета.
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
- **Type Definitions (`.d.ts`):** Rollup с esbuild только удаляет типы. Для генерации деклараций (`.d.ts`) запускается отдельный процесс `api-extractor` (инструмент от Microsoft), который собирает все типы в один плоский файл (dts rollup), скрывая внутренние неэкспортируемые типы.
