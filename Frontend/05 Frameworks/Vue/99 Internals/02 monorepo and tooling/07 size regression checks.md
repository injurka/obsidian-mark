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
> Версия исходников · [Vue 3.5.47 · usage-size.js](https://github.com/vuejs/core/blob/v3.5.47/scripts/usage-size.js).

## Сколько байтов получит приложение

Добавили одну функцию в ядро. Размер глобальной сборки вырос, но в минимальном приложении размер мог остаться прежним. Ответ зависит от того, какой артефакт измеряется и остаётся ли новая функция после удаления неиспользуемого кода.

Схема двух путей измерения в репозитории Vue.

```mermaid
flowchart TD
  A["Исходники одного коммита"] --> B["Сборка пакета"] --> C["Размер готового файла"]
  B --> D["Импорт в небольшое приложение"] --> E["Rollup и минификация SWC"]
  E --> F["Размер выбранного сценария"]
  C --> G["Исходные байты, gzip и Brotli"]
  F --> G
```

- [scripts/build.js](https://github.com/vuejs/core/blob/v3.5.47/scripts/build.js) содержит проверки собранных артефактов. Например, `packages/vue/dist/vue.global.prod.js` появляется при сборке.
- [scripts/usage-size.js](https://github.com/vuejs/core/blob/v3.5.47/scripts/usage-size.js) запускает сценарии с разными импортами, применяет Rollup и минификацию SWC.
- [scripts/size-report.js](https://github.com/vuejs/core/blob/v3.5.47/scripts/size-report.js) формирует сравнение с предыдущими данными. Условия запуска описаны в [workflow](https://github.com/vuejs/core/blob/v3.5.47/.github/workflows/size-report.yml).

## Независимая проверка одного файла

```js
import { readFileSync } from 'node:fs'
import { gzipSync, brotliCompressSync } from 'node:zlib'
const bytes = readFileSync(process.argv[2])
console.table({
  raw: bytes.length,
  gzip: gzipSync(bytes).length,
  brotli: brotliCompressSync(bytes).length
})
```

Сохраните пример как `measure.mjs` и передайте путь к файлу через `node measure.mjs dist/app.js`. Это локальная оценка, используйте одинаковые настройки и версию Node.js для обеих сборок. Реальная передача зависит от согласованного кодирования на сервере, заголовков и кэша. Объём JavaScript после распаковки важен для разбора и выполнения.

Для локализации регрессии сравните набор экспортов, точку входа, формат модуля и значения флагов разработки. Изменение размера сжатого файла само по себе не доказывает изменение скорости первого кадра.

[[02 rollup build pipeline]] · [[Monorepo (pnpm workspace, Turborepo)]]
