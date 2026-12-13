---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/code-quality
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Git Hooks (Husky, lint-staged)

Хуки — это локальный фильтр перед коммитом и пушем: Husky ставит shell-скрипты в `.git/hooks`, lint-staged прогоняет линтер и форматтер только по изменённым файлам, commitlint проверяет сообщение коммита. Задача хуков — не пустить мусор в историю, а не заменить CI.

> [!info] Актуально на декабрь 2026: husky 9.1.7, lint-staged 17.7.0, `@commitlint/cli` 21.3.0, lefthook (альтернатива, отдельный бинарь).

Схема: путь коммита через хуки — pre-commit, commit-msg, pre-push, и почему CI всё равно остаётся источником истины.

```mermaid
flowchart TD
  ADD["git add: файлы в индексе"] --> CMT["git commit"]
  CMT --> PC["pre-commit: husky"]
  PC --> LST["lint-staged: только staged-файлы"]
  LST --> ESL["eslint --fix"]
  ESL --> PRT["prettier --write"]
  PRT --> IDX["lint-staged возвращает правки в индекс"]
  IDX --> MSG["commit-msg: commitlint"]
  MSG --> OK["коммит создан"]
  MSG --> REJ["отказ: нужен type(scope): subject"]
  REJ --> CMT
  OK --> PSH["git push"]
  PSH --> PP["pre-push: vue-tsc --build и vitest"]
  PP --> CI["CI: lint, type-check, test, build"]
  BYP["--no-verify или HUSKY=0"] -.-> CI
```

## Установка

```bash
npm i -D husky lint-staged @commitlint/cli @commitlint/config-conventional
npx husky init          # создаёт .husky/pre-commit и правит "prepare"
```

```json
{
  "scripts": {
    "prepare": "husky",
    "lint": "eslint . --fix",
    "format": "prettier --write .",
    "type-check": "vue-tsc --build",
    "test:unit": "vitest run"
  }
}
```

В husky 9 из скриптов убрана служебная шапка `#!/usr/bin/env sh` + `. "$(dirname -- "$0")/_/husky.sh"` — файл хука это просто shell-команда. Старые гайды с этой шапкой дают deprecation-предупреждение.

## lint-staged: только то, что в индексе

```json
{
  "lint-staged": {
    "*.{ts,vue}": ["eslint --fix", "prettier --write"],
    "*.{json,md,css,scss}": ["prettier --write"]
  }
}
```

```js
// .husky/pre-commit
npx lint-staged
```

Что важно знать:

- Команды получают **staged**-файлы, а не весь проект — поэтому хук быстрый даже на большом репозитории.
- Массив команд выполняется последовательно над одним файлом; разные глобы — параллельно (`--concurrent`).
- `--fix` меняет рабочую копию; lint-staged сам добавляет исправления в индекс, но при частичном стейджинге остаток остаётся в рабочей копии.
- Если файлов нет — хук не запускает ничего и не падает.

> [!danger] Не запускай `vue-tsc` из lint-staged. Проверка типов требует всего проекта, а lint-staged передаёт список файлов: получишь либо `TS6305`, либо полную проверку на каждый коммит. Типы — в `pre-push` или CI.

## commitlint: conventional commits

```js
// commitlint.config.js
export default { extends: ['@commitlint/config-conventional'] }
```

```sh
# .husky/commit-msg
npx --no -- commitlint --edit "$1"
```

Формат `type(scope): subject` — `feat(ui): add DatePicker`, `fix(router): handle empty params`. Типы: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Бонус — из этих сообщений генерируется CHANGELOG и вычисляется semver.

## pre-commit vs pre-push

| | pre-commit | pre-push |
|---|---|---|
| Бюджет времени | 1–5 секунд | 10–60 секунд |
| Типичное содержимое | `lint-staged`, `prettier` | `vue-tsc --build`, unit-тесты |
| Частота | каждый коммит (включая WIP) | перед публикацией ветки |
| Риск раздражения | высокий при тяжёлых проверках | низкий |
| Обход | `--no-verify` почти всегда | реже |

```sh
# .husky/pre-push
npm run type-check && npm run test:unit
```

Правило: всё, что дольше пяти секунд, уезжает в pre-push. Иначе разработчик начинает коммитить с `-n` и хуков фактически нет.

## Lefthook как альтернатива

Один Go-бинарь, конфиг в YAML, параллельный запуск без Node-обвязки:

```yaml
# lefthook.yml
pre-commit:
  parallel: true
  commands:
    lint:
      glob: "*.{ts,vue}"
      run: npx eslint --fix {staged_files} && git add {staged_files}
    format:
      glob: "*.{ts,vue,json,md}"
      run: npx prettier --write {staged_files} && git add {staged_files}

commit-msg:
  commands:
    commitlint:
      run: npx commitlint --edit {1}
```

```bash
npm i -D lefthook && npx lefthook install
```

Плюсы: скорость, нет зависимости от node при самом запуске, одинаково работает в монорепо с несколькими пакетами. Минусы: ещё один инструмент, `{staged_files}` подставляет файлы без кавычек — пути с пробелами надо экранировать.

## Обход хуков

```bash
git commit --no-verify -m "wip"   # пропускает pre-commit и commit-msg
HUSKY=0 git commit -m "wip"       # отключает все хуки husky
```

Это нормальный аварийный выход (срочный хотфикс, сломанный линтер), но не рабочий режим. Признак проблемного сетапа: в команде появилась привычка коммитить с `-n`.

## CI не должен доверять хукам

Хуки живут в `.git/hooks` и не ставятся сами: клон без `npm install`, CI-раннер, `--no-verify`, коммит из IDE с отключёнными хуками. Поэтому все те же проверки дублируются в пайплайне, и CI — источник истины:

```yaml
- run: npm ci
- run: npm run lint:check
- run: npm run type-check
- run: npm run test:unit
```

Что проверять в хуках, а что только в CI: **всё** можно и в хуках, но type-check и тесты — на push; полный прогон линта и сборка — только CI.

## Связанное

[[ESLint (eslint-plugin-vue) & Prettier]]
[[vue-tsc (Type Checking)]]
[[Monorepo (pnpm workspace, Turborepo)]]
[[Vitest]]
[[Testing Strategy]]
