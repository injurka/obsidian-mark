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

# Monorepo (pnpm workspace, Turborepo)

Монорепо для Vue — это pnpm-workspaces (кто где лежит и как связан) плюс Turborepo (что пересобирать и когда кеш валиден). Первое даёт симлинки между пакетами и единый lockfile, второе — параллельный запуск задач с кешем по хешу содержимого.

> [!info] Актуально на декабрь 2026: pnpm 10 (workspace-конфиг в отдельном YAML), Turborepo 2.11.14. Nx — альтернатива с более жёсткой моделью.

Схема: workspace связывает пакеты, Turborepo строит граф задач и по хешу решает, что действительно пересобирать.

```mermaid
flowchart TD
  WS["pnpm-workspace.yaml: apps и packages"] --> LINK["workspace:*: симлинки между пакетами"]
  WS --> LOCK["единый pnpm-lock.yaml"]
  WS --> CAT["catalog: общие версии vue"]
  LINK --> RUN["turbo run build"]
  RUN --> GRAPH["граф пакетов по dependencies"]
  GRAPH --> DEP["dependsOn ^build: сперва зависимости"]
  DEP --> HASH["хеш: файлы пакета, turbo.json, lockfile, env"]
  HASH --> HIT["cache hit: задача не запускается"]
  HASH --> MISS["cache miss: задача выполняется"]
  MISS --> OUT["outputs: dist, coverage"]
  RUN --> FILT["фильтр по пакету или изменениям ветки"]
  HASH --> RC["remote cache: общий с CI"]
```

## Структура

```text
acme/
├─ apps/
│  ├─ web/              # Vite + Vue, приватный
│  └─ admin/
├─ packages/
│  ├─ ui/               # @acme/ui — публикуемый UI-кит
│  ├─ shared/           # типы, утилиты, API-клиент
│  └─ tsconfig/         # @acme/tsconfig — общие tsconfig
├─ pnpm-workspace.yaml
├─ turbo.json
└─ package.json         # private: true
```

```yaml
# pnpm-workspace.yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

```json
// packages/ui/package.json
{
  "name": "@acme/ui",
  "dependencies": { "@acme/shared": "workspace:*" }
}
```

`workspace:*` — обязательная запись: pnpm подставит локальную версию и упадёт при публикации пакета с неразрешённой ссылкой, если что-то забыли. В `pnpm-workspace.yaml` (pnpm 9.5+) можно держать `catalog:` — единый список версий для всех пакетов, чтобы `vue` не разъезжался по трём `package.json`.

## Turborepo: задачи и граф

```json
// turbo.json
{
  "$schema": "https://turbo.build/schema.json",
  "ui": "tui",
  "globalEnv": ["NODE_ENV"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "inputs": ["$TURBO_DEFAULT$", "!**/*.md"],
      "outputs": ["dist/**"]
    },
    "type-check": { "dependsOn": ["^build"], "outputs": [] },
    "lint": { "outputs": [] },
    "test": { "dependsOn": ["build"], "outputs": ["coverage/**"] },
    "dev": { "cache": false, "persistent": true }
  }
}
```

| Поле | Смысл |
|---|---|
| `tasks` | в Turborepo 2 переименовано из `pipeline`; старое имя не работает |
| `dependsOn: ["^build"]` | сначала `build` у **зависимых** пакетов |
| `dependsOn: ["build"]` | сначала `build` в **этом же** пакете |
| `outputs` | что кешировать; пустой массив = ничего (линт, типы) |
| `inputs` | что влияет на хеш; `$TURBO_DEFAULT$` — все файлы пакета |
| `persistent: true` | долгоживущие процессы (`vite dev`), нельзя кешировать |
| `env` | переменные, попадающие в хеш задачи |

Хеш считается по содержимому файлов, `turbo.json`, lockfile и перечисленным `env`. Изменился один пакет — пересобираются только он и зависимые от него.

```bash
turbo run build --filter=web            # только app web
turbo run test --filter='...[origin/main]'  # всё, что затронуто веткой
turbo run build --dry=json              # посмотреть граф и хеши, ничего не запуская
turbo run build --force                 # игнорировать кеш
```

## Remote cache

Локальный кеш лежит в `node_modules/.cache/turbo` и умирает вместе с клоном. Remote cache общий на команду и CI:

```bash
turbo login && turbo link   # Vercel Remote Cache
```

В CI кеш подключается переменными `TURBO_TOKEN` + `TURBO_TEAM`; для self-hosted есть открытая реализация Remote Cache API, которая поднимается одним контейнером. Выигрыш реальный: сборка, посчитанная на машине разработчика, не повторяется на раннере.

## Публикация UI-кита

```json
// packages/ui/package.json
{
  "name": "@acme/ui",
  "type": "module",
  "sideEffects": ["**/*.css"],
  "files": ["dist"],
  "exports": {
    ".": { "types": "./dist/types/index.d.ts", "import": "./dist/ui.js" },
    "./style.css": "./dist/ui.css"
  },
  "peerDependencies": { "vue": "^3.5.0" }
}
```

```ts
// packages/ui/vite.config.ts
export default defineConfig({
  plugins: [vue()],
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'ui' },
    rolldownOptions: { external: ['vue'] },
  },
})
```

```json
// packages/ui/package.json → scripts
{
  "build": "vite build && vue-tsc -p tsconfig.lib.json --declaration --emitDeclarationOnly"
}
```

`vue` — всегда `peerDependencies`, иначе в приложении окажется две копии рантайма и сломается `provide/inject`. `sideEffects` обязателен: без него сборщик выкинет импорт `style.css`.

## Версионирование и changelog

Changesets — стандарт для pnpm-монорепо:

```bash
pnpm add -Dw @changesets/cli
pnpm changeset init
pnpm changeset          # выбрать пакеты и тип бампа (patch/minor/major)
pnpm changeset version  # поднять версии и собрать CHANGELOG
pnpm changeset publish  # опубликовать в npm
```

В CI — `changesets/action`: открывает release-PR и публикует после мержа. Для UI-кита удобен `fixed`-режим (все пакеты одной версией) или `independent` — по пакетам.

## CI

```yaml
- uses: pnpm/action-setup@v4
- uses: actions/setup-node@v4
  with: { node-version: 22.12, cache: pnpm }
- run: pnpm install --frozen-lockfile
- run: pnpm turbo run lint type-check test build --filter='...[origin/main]'
```

`--frozen-lockfile` — в CI обязательно: иначе pnpm молча обновит зависимости и хеш Turborepo разойдётся с локальным.

## Nx кратко

Nx даёт граф проекта, генераторы, `nx affected` и правила границ модулей (`@nx/enforce-module-boundaries`) — то есть запрет «из `ui` импортировать `app`». Цена — свой формат конфигов, свои executors и более крутая кривая входа. Когда выбирать: десятки пакетов, несколько команд, нужны генераторы и жёсткие границы. Для 3–10 пакетов Turborepo проще и быстрее.

## Связанное

[[Vite & Rolldown]]
[[vue-tsc (Type Checking)]]
[[ESLint (eslint-plugin-vue) & Prettier]]
[[Git Hooks (Husky, lint-staged)]]
[[Micro-frontends with Vue]]
