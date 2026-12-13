---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/typescript
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# vue-tsc (Type Checking)

`vue-tsc` — обёртка над `tsc`, которая умеет читать `.vue`. Vite типы только **вырезает** (Oxc), поэтому проверка типов — отдельный шаг: в IDE на лету, в CI — `vue-tsc --noEmit`.

> [!info] Актуально на декабрь 2026: `vue-tsc` 3.4.1 (language-tools, тот же `language-core`, что у сервера). TypeScript в проекте — 5.x-ветка API; TypeScript 7.0.2 — отдельный нативный Go-порт.

Схема: проверка типов отдельным процессом — от CLI до шага CI, при том что Vite только стирает аннотации.

```mermaid
flowchart TD
  SRC["src: файлы .ts и .vue"] --> CLI["vue-tsc: обёртка над tsc"]
  CLI --> VC["language-core: SFC в виртуальные TS-файлы"]
  VC --> CHK["проверка типов всего проекта"]
  CHK --> OK["0 ошибок"]
  CHK --> BAD["ошибки: TS2307, TS6305, TS6059"]
  BAD --> FIX["правка include, composite, jsx"]
  FIX --> CHK
  OK --> CI["CI: шаг type-check зелёный"]
  CI --> BUILD["build: Oxc только стирает аннотации"]
  WATCH["vite-plugin-checker или vue-tsc --watch"] --> CHK
  GEN["--declaration --emitDeclarationOnly"] --> DTS["dist/types: .d.ts для UI-кита"]
```

## Зачем отдельная команда

| Инструмент | Что делает с типами |
|---|---|
| Rolldown / Oxc (Vite) | Стирает аннотации, ни одной проверки |
| `tsc` | Проверяет `.ts`, но `.vue` для него — мусор |
| `vue-tsc` | Проверяет `.ts` + `.vue`, включая шаблоны |
| IDE-сервер | То же, но лениво и только для открытых файлов |

Проверка типов требует знания **всего** модульного графа, поэтому её нельзя вставить в трансформацию одного файла: либо отдельный процесс, либо отдельный шаг CI.

## Базовые команды

```bash
vue-tsc --noEmit                  # проверка без вывода файлов (главный сценарий)
vue-tsc --build                   # project references (tsconfig.json с references)
vue-tsc --noEmit --watch          # режим наблюдателя рядом с vite dev
vue-tsc -p tsconfig.app.json      # конкретный проект
vue-tsc --noEmit --incremental    # кеш в tsBuildInfoFile — в 2–5 раз быстрее
```

`--build` несовместим с `--noEmit` в старом смысле: в references-режиме `noEmit` задаётся в самих tsconfig (`"noEmit": true`), а артефакты — только `.tsbuildinfo`.

## Генерация типов для UI-кита

```bash
vue-tsc -p tsconfig.lib.json --declaration --emitDeclarationOnly
```

Так собирается `dist/types` для библиотеки компонентов: Vite делает JS, `vue-tsc` — `.d.ts` для SFC. В `package.json` пакета — `"types": "./dist/types/index.d.ts"`.

## Интеграция с dev-сервером

`vite-plugin-checker` запускает `vue-tsc` в отдельном воркере и показывает ошибки оверлеем, не блокируя HMR:

```ts
import checker from 'vite-plugin-checker'

export default defineConfig({
  plugins: [
    vue(),
    checker({
      vueTsc: { tsconfigPath: 'tsconfig.app.json' },
      eslint: { lintCommand: 'eslint "./src/**/*.{ts,vue}"' },
    }),
  ],
})
```

Цена: второй TypeScript-процесс ест память. На слабых машинах или в монорепо лучше `vue-tsc --watch` в отдельном терминале.

## CI

```yaml
# .github/workflows/ci.yml (фрагмент)
- uses: actions/checkout@v4
- uses: actions/setup-node@v4
  with: { node-version: 22.12, cache: npm }
- run: npm ci
- run: npm run type-check
- run: npm run build
```

```json
{
  "scripts": {
    "dev": "vite",
    "build": "npm-run-all2 build-only type-check",
    "build-only": "vite build",
    "type-check": "vue-tsc --build",
    "test:unit": "vitest run"
  }
}
```

`npm-run-all2` (`run-p`/`run-s`) — то, что использует `create-vue`; можно заменить на `concurrently` или `turbo run`.

## Чем отличается от IDE-проверки

| | IDE | `vue-tsc` |
|---|---|---|
| Область | открытые файлы + зависимости | весь проект по `include` |
| Запуск | по мере ввода | по команде / в CI |
| Версия TS | из редактора или `tsdk` | из `node_modules` |
| Шаблоны | проверяются | проверяются |
| Пропуск | ошибки в неоткрытых файлах не видны | ничего не пропускает |

Правило: зелёный `vue-tsc` — единственный критерий. «В IDE не подчёркнуто» ничего не значит.

## TypeScript 7 (Go) и совместимость

TS 7.0.2 — нативный порт на Go: быстрее в разы, но языковой сервер и плагины работают через публичный JS API, который у нативного порта покрыт не полностью. Практика на декабрь 2026:

- `vue-tsc` 3.4.x держи `typescript` 5.x в `devDependencies` — это проверенная связка.
- `tsgo`/TS 7 полезен для чисто-`.ts` кода и как ускоритель, но SFC-проверку он не заменяет, пока language-tools не подтвердит поддержку.
- Перед апгрейдом `typescript` прогоняй `vue-tsc --noEmit` на реальном проекте: ломаются обычно `verbatimModuleSyntax` и `skipLibCheck`-края.

> [!warning] Не ставь TS 7 «просто чтобы быстрее», не проверив `vue-tsc`: расхождение версий TS в IDE и в CLI — самый частый источник «локально зелёно, в CI красно».

## Типичные ошибки

| Ошибка | Причина | Лечение |
|---|---|---|
| `TS2307: Cannot find module './Foo.vue'` | нет `*.vue` в `include`, стоит шим-заглушка | поправить `include`, убрать `declare module '*.vue'` |
| `TS6305: Output file has not been built from source file` | references без `composite: true` | включить `composite`, пересобрать `--build` |
| `TS6059: File is not under 'rootDir'` | общий код вне `src` | расширить `rootDir`/`include` или вынести пакет |
| `TS2688: Cannot find type definition file for 'vite/client'` | `types` указывает на отсутствующий пакет | `"types": ["vite/client"]` + `vite` в зависимостях |
| `TS17004: Cannot use JSX unless the '--jsx' flag is provided` | TSX без `jsx: "preserve"` | добавить `jsx` + `jsxImportSource: "vue"` |
| Проверка «зависает» на 100% CPU | огромный `include` (`**/*`) и `node_modules` | сузить `include`, `skipLibCheck: true` |

## Связанное

[[Vue Language Tools (Volar)]]
[[TypeScript with Vue]]
[[Generic Components]]
[[Git Hooks (Husky, lint-staged)]]
[[Vitest]]
