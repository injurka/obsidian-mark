---
type: note
tags:
  - vue/ecosystem
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vite & Rolldown

Vite — это дев-сервер на нативных ES-модулях плюс продакшн-сборщик под ним. В Vite 8 обе роли закрывает один тулчейн: **Rolldown** (бандлер на Rust) и **Oxc** (парсер/трансформер/минификатор) заменили esbuild и Rollup целиком — от пре-бандлинга зависимостей до финального чанка.

> [!info] Актуально на декабрь 2026: Vite 8.4.2 (Rolldown 1.5.0). Требует Node 20.19+ или 22.12+.

Схема: два режима одного тулчейна — dev и build идут через Rolldown и Oxc, а плагины подключаются к обоим.

```mermaid
flowchart TD
  SRC["исходники: .vue, .ts, .css"] --> D1
  SRC --> B1
  subgraph DEV["dev"]
    D1["нативные ES-модули"] --> D2["пре-бандлинг зависимостей: Rolldown"]
    D2 --> D3["трансформация TS/JSX: Oxc"]
    D3 --> D4["модули и HMR в браузер"]
  end
  subgraph BUILD["build"]
    B1["вход: Rolldown"] --> B2["трансформация TS/JSX: Oxc"]
    B2 --> B3["минификация JS: Oxc"]
    B3 --> B4["минификация CSS: Lightning CSS"]
    B4 --> B5["чанки: output.codeSplitting"]
    B5 --> B6["dist: js, css, assets"]
  end
  P["плагины: хуки Rolldown и Vite"] --> D2
  P --> B2
```

## Что именно заменили

| Задача | Было (Vite ≤ 7) | Стало (Vite 8) |
|---|---|---|
| Бандлинг продакшена | Rollup (JS) | Rolldown (Rust) |
| Пре-бандлинг зависимостей | esbuild | Rolldown |
| Трансформация TS/JSX | esbuild | Oxc transformer |
| Минификация JS | esbuild | Oxc minifier |
| Минификация CSS | esbuild | Lightning CSS |
| Плагинный API | Rollup-совместимый | Rolldown-совместимый (суперсет Rollup) |

Смысл не только в скорости (сборки в 10–30 раз быстрее на больших проектах), но и в том, что dev и build идут через **один** пайплайн: раньше расхождение esbuild-трансформа и Rollup-бандлинга давало класс багов «в dev работает, в prod нет».

## Плагины: что осталось совместимым

Vite-плагин — это Rolldown-плагин плюс несколько Vite-специфичных хуков. Экосистема переехала почти без правок, но не вся:

- Хуки сохранены: `resolveId`, `load`, `transform`, `buildStart`, `renderChunk`, `generateBundle` и остальные.
- **Не поддерживаются**: `shouldTransformCachedModule`, `resolveImportMeta`, `renderDynamicImport`, форматы вывода `system` и `amd`.
- «Параллельные» хуки Rollup выполняются последовательно — плагины, рассчитывавшие на параллельность, надо проверять.
- `bundle` в `generateBundle`/`writeBundle` больше не разделяется между хуками; присваивание `bundle[foo]` не работает — только `this.emitFile()`.
- `withFilter(plugin, { transform: { id: /.../ } })` из `vite` навешивает фильтр на чужой плагин, не форкая его.

Хуки можно описывать объектом с фильтром — плагин перестаёт вызываться на каждый файл:

```ts
const plugin = {
  name: 'only-vue-files',
  transform: {
    filter: { id: /\.vue$/ },
    handler(code, id) {
      return { code, map: null }
    },
  },
}
```

> [!tip] Для отладки порядка плагинов ставь `vite-plugin-inspect` и открывай `localhost:5173/__inspect/` — видно каждый шаг трансформации.

## Автоконвертация старых опций

Старые ключи не выпилены сразу, а конвертируются в новые:

```ts
export default defineConfig({
  // было build.rollupOptions → стало build.rolldownOptions (старое deprecated)
  build: {
    rolldownOptions: {
      external: ['node:fs'],
      output: { assetFileNames: 'assets/[name]-[hash][extname]' },
    },
  },
  // было esbuild → стало oxc
  oxc: { jsx: { runtime: 'automatic', importSource: 'vue' } },
})
```

| Старое | Новое |
|---|---|
| `build.rollupOptions` | `build.rolldownOptions` |
| `worker.rollupOptions` | `worker.rolldownOptions` |
| `esbuild.jsx` | `oxc.jsx` |
| `esbuild.define` | `oxc.define` |
| `optimizeDeps.esbuildOptions` | `optimizeDeps.rolldownOptions` |
| `build.commonjsOptions` | no-op |
| `output.manualChunks` (объект) | `output.codeSplitting` |
| `transformWithEsbuild` | `transformWithOxc` |

Объектная форма `manualChunks` удалена, функциональная — deprecated: Rolldown предлагает `output.codeSplitting` с группами (см. [Rolldown docs](https://rolldown.rs/in-depth/manual-code-splitting)).

## Новое в Vite 8

- **`devtools: true`** — интеграция с Vite DevTools: инспекция дев-сервера и анализ сборки. Статус: **экспериментально**. Нужны `@vitejs/devtools` (+ `@vitejs/devtools-vite` и `@vitejs/devtools-rolldown` для обеих фаз). Плагинный `config`-хук это поле менять не может — только конфиг пользователя.
- **`resolve.tsconfigPaths: true`** — резолв импортов через `paths` из `tsconfig.json`, без `vite-tsconfig-paths`. Цена — производительность; для `.less` не работает, для CSS-файлов нужен явный `include` с расширением.
- **`server.forwardConsole`** — браузерные `console.*` и необработанные ошибки уходят в терминал Vite. Автовключение, если рядом обнаружен AI-агент.
- **`emitDecoratorMetadata`** поддерживается **частично**: полный вариант требует вывода типов компилятором, Oxc его не делает. Нативные декораторы Oxc ещё не опускает — мост через `@rolldown/plugin-babel`.
- `build.target` по умолчанию поднят до Baseline Widely Available на 2026-01-01 (Chrome 111, Safari 16.4).

## Окружения (Environment API)

Модель «client + опциональный ssr» заменена произвольным числом окружений: у каждого свой резолв, свой модульный граф, свой рантайм. Статус API — **release candidate**: стабильность между мажорами обещана, часть точечных API ещё экспериментальна.

```ts
export default defineConfig({
  environments: {
    client: { build: { outDir: 'dist/client' } },
    ssr: { resolve: { noExternal: true } },
  },
})
```

Фреймворки строят на этом кастомные окружения: Cloudflare-плагин гоняет серверный код в `workerd` прямо в dev. Текущее окружение доступно плагину как `this.environment` (имя, `moduleGraph`, `config`). `buildStart`/`buildEnd` по умолчанию зовутся только для `client`, пока не включён `perEnvironmentStartEndDuringDev`.

## Пример конфига Vue-проекта

```ts
// vite.config.ts
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig({
  plugins: [vue(), vueDevTools()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // ошибки из браузера прилетают в терминал рядом с выводом сервера
    forwardConsole: { unhandledErrors: true, logLevels: ['warn', 'error'] },
  },
  build: {
    sourcemap: true,
    rolldownOptions: {
      output: { assetFileNames: 'assets/[name]-[hash][extname]' },
    },
  },
})
```

`import.meta.glob`, `?raw`, `?url`, worker-импорты, CSS-модули — без изменений: это слой Vite, а не бандлера.

## Migration Guide: чеклист

1. Node 20.19+ / 22.12+, затем `npm i -D vite@^8`.
2. Если стоял `"vite": "npm:rolldown-vite@7.x"` — вернуть обычный пакет: это был техпревью Vite 7 с Rolldown, а не постоянная схема.
3. Переименовать `rollupOptions` → `rolldownOptions`, `esbuild` → `oxc`.
4. Проверить `build.minify`: значение `'esbuild'` требует установленного `esbuild` и уйдёт в будущем; по умолчанию работает Oxc minifier.
5. Прогнать `vite build`, прочитать предупреждения конвертации; итог виден в `configResolved` (`config.oxc`, `config.optimizeDeps.rolldownOptions`).
6. Проверить CJS-импорты: интероп `default` стал единым для dev и build. Временно спасает `legacy.inconsistentCjsInterop: true`.
7. Заменить объектный `manualChunks` на `codeSplitting`.
8. Сбросить CI-кеши — артефакты и хеши несовместимы с Vite 7.

## Откат

Полного «выключить Rolldown» в Vite 8 нет. Варианты:

- **Вернуться на Vite 7** (`npm i -D vite@^7`) — там Rollup и esbuild.
- **`rolldown-vite`** (`"vite": "npm:rolldown-vite@7.2.2"`) — тот же Vite 7, но уже с Rolldown: промежуточный шаг миграции, а не откат.

> [!warning] Не смешивай: `rolldown-vite` ставится только вместо `vite@7`. На Vite 8 этот алиас не нужен и ломает типы.

## Карта раздела

[[MOC 10 Ecosystem]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

## Практика

**Упражнение.** Миграция конфига на Vite 8 с замером до и после — 30–40 минут.

- Шаги:
  1. Зафиксировать baseline: время `vite build`, размер `dist` и список чанков; поднять Node до 22.12+ и поставить `vite@^8`.
  2. Переименовать ключи: `build.rollupOptions` → `rolldownOptions`, `esbuild` → `oxc`, `optimizeDeps.esbuildOptions` → `optimizeDeps.rolldownOptions`.
  3. Объектный `output.manualChunks` заменить на `output.codeSplitting` и проверить, что vendor-чанк на месте.
  4. Прогнать `vite build`, прочитать предупреждения конвертации и сверить итог в `configResolved` (`config.oxc`, `config.optimizeDeps.rolldownOptions`).
  5. Сбросить CI-кеш и сравнить время сборки и размер бандла с baseline.
- Критерий готовности:
  - [ ] `vite build` проходит без предупреждений о deprecated-ключах.
  - [ ] Состав чанков тот же, размер в пределах ±10% от baseline.
  - [ ] Dev-сервер стартует, HMR на `.vue` работает, тесты зелёные.

**Вопросы для самопроверки.**

1. **Базовый.** Что в Vite 8 отвечает за бандлинг, пре-бандлинг зависимостей и минификацию?
   <details><summary>Ответ</summary>

   Бандлинг и пре-бандлинг — Rolldown, трансформация TS/JSX и минификация JS — Oxc, минификация CSS — Lightning CSS. esbuild и Rollup из пайплайна убраны целиком, поэтому dev и build идут через один тулчейн.
   </details>

2. **Средний.** Почему единый пайплайн dev и build убирает класс багов «в dev работает, в prod нет»?
   <details><summary>Ответ</summary>

   Раньше dev трансформировал esbuild, а продакшен собирал Rollup: код по-разному обрабатывался, и расхождение проявлялось только после сборки. Теперь обе фазы используют Rolldown и Oxc, поэтому семантика модулей и трансформации совпадает.
   </details>

3. **Сложный.** Что делать с плагином, который полагался на параллельные хуки или присваивал `bundle[foo]`?
   <details><summary>Ответ</summary>

   Переписать: «параллельные» хуки Rolldown выполняет последовательно, а общий `bundle` в `generateBundle` больше не разделяется между хуками — файлы добавляют только через `this.emitFile()`. Если правка невозможна, плагин ищут замену или форкают; `shouldTransformCachedModule`, `resolveImportMeta` и форматы `system`/`amd` не поддерживаются вовсе.
   </details>

## Связанное

[[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]]
[[vue-tsc (Type Checking)]]
[[Code Splitting & Chunking]]
[[Service Workers & PWA (Vite PWA)]]
[[Vue DevTools (Standalone & Vite Plugin)]]
