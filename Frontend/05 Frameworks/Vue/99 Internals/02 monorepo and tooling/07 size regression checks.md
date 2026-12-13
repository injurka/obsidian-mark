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

# Size Regression Checks

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **`checkSize(file)` в `scripts/build.js`** считает размер каждого артефакта: `content.length` для min и `zlib.brotliCompressSync` для сжатого.
- **Метрика — brotli-размер прод-сборки** (`vue.global.prod.js`, `vue.runtime.esm-bundler.js`), а не сырой файл.
- **Baseline — ветка `main`;** бот `size-report` сравнивает размеры и постит в PR дельту в байтах.
- **Проверяется и минимальный fixture** (`createApp`): прогон через Rollup + Terser меряет реальный «tree-shaken» вес, а не только global-бандл.
- **Лимит размера объясняет часть кода:** побитовые `ShapeFlags` вместо объектов булевых полей, короткие имена, отказ от классов.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Push / PR"] --> B["Сборка prod-бандлов"]
    B --> C["Terser"]
    C --> D["Brotli / gzip"]
    D --> E["Размеры в KB"]
    E --> F{"Сравнение с baseline main"}
    F -->|"рост выше порога"| G["Warning в PR"]
    F -->|"стабильно или меньше"| H["CI Passed"]
```

## Ссылки на исходный код
- `scripts/build.js` — секция вывода статистики (checkSize).
- `scripts/check-size.js` (или аналогичный скрипт в тулинге) — скрипт для расчета размеров.
- `.github/workflows/size-report.yml` — CI workflow.
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

Во время сборки скрипт берет итоговые файлы (например, `packages/vue/dist/vue.global.prod.js`), пропускает их через алгоритм сжатия и вычисляет размер.

Упрощенный пример логики (как это делает Vue под капотом):

```javascript
import fs from 'node:fs'
import zlib from 'node:zlib'

export function checkSize(file) {
  const content = fs.readFileSync(file)
  // Размер минифицированного файла
  const minSize = (content.length / 1024).toFixed(2) + 'kb'
  // Размер после сжатия (Brotli используется как современный стандарт вместо Gzip)
  const compressed = zlib.brotliCompressSync(content)
  const brotliSize = (compressed.length / 1024).toFixed(2) + 'kb'
  
  console.log(`${file}: ${minSize} / brotli: ${brotliSize}`)
}
```

В CI эта статистика сравнивается с "эталонными" размерами из ветки `main`. Специальный бот (size-report) оставляет комментарий в Pull Request в виде таблицы, показывая изменения в байтах (Δ).

## Оптимизации и Edge Cases (Подводные камни)

- **Brotli vs Gzip:** Vue сместил фокус на метрику размера Brotli, так как большинство современных CDN и браузеров используют именно его. Brotli сжимает JavaScript эффективнее Gzip примерно на 15-20%.
- **Микрооптимизации кода (Micro-optimizations):** Из-за строгого лимита размера код Vue часто содержит конструкции, которые могут показаться "грязными" (dirty hacks).
  Например:
  - Использование побитовых операторов (Bitwise flags) для хранения состояния узлов (ShapeFlags) вместо объектов с булевыми свойствами. Это экономит десятки байт на каждом узле и быстрее парсится.
  - Сокращение имен внутренних констант.
  - Избегание ES-классов (`class`), так как методы классов нельзя безопасно переименовать (mangle) минификатором, в отличие от функций и ключей локальных объектов.
- **Tree-Shaking Baseline:** Проверяется не только глобальная сборка, но и минимальная рабочая сборка (базовый импорт `createApp`). Создается минимальный fixture-файл, прогоняется через Rollup + Terser, и оценивается реальный вес кода, который "уйдет" в production пользователя.
