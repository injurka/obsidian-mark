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

# ESLint (eslint-plugin-vue) & Prettier

Линтер отвечает за ошибки и потенциальные баги, форматтер — за пробелы и кавычки. Смешивать их нельзя: форматные правила в ядре ESLint объявлены устаревшими (и вынесены в `@stylistic`), поэтому связка стандартная — `eslint-plugin-vue` + `typescript-eslint` для правил, Prettier для стиля.

> [!info] Актуально на декабрь 2026: ESLint 10.17.0 (только плоский конфиг), `eslint-plugin-vue` 10.13.0, `typescript-eslint` 8.75.0, Prettier 3.10.2. Альтернатива: oxlint 1.97.0 / oxfmt 0.82.0.

Схема: линт и форматирование до коммита — автофиксы возвращаются в индекс, а CI повторяет проверку без правок.

```mermaid
flowchart TD
  CODE["исходник: .ts и .vue"] --> PARSE["vue-eslint-parser и TS-парсер"]
  PARSE --> CFG["eslint.config.js: плоский конфиг, последний блок побеждает"]
  CFG --> RULES["правила: eslint-plugin-vue и typescript-eslint"]
  RULES --> DIAG["ошибки и предупреждения"]
  DIAG --> FIX["eslint --fix: автоисправления"]
  FIX --> PRT["prettier --write: форматирование"]
  PRT --> STAGE["git add: результат в индекс"]
  STAGE --> HOOK["pre-commit: husky и lint-staged"]
  CFG --> OFF["eslint-config-prettier: гасит конфликтующие правила"]
  DIAG --> CI["CI: eslint . --max-warnings=0"]
  PRT --> CIF["CI: prettier --check"]
```

## Плоский конфиг — единственный формат

`.eslintrc*` в ESLint 10 не поддерживается вообще. Конфиг — `eslint.config.js` (или `.mjs`, `.ts` с `jiti`) и массив блоков: побеждает последний подходящий.

```js
// eslint.config.js
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'
import prettier from 'eslint-config-prettier'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist/**', 'coverage/**', 'src/auto-imports.d.ts', 'src/components.d.ts']),

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],

  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        // внутри <script lang="ts"> разбирает уже TS-парсер
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
      },
    },
  },

  {
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/block-order': ['error', { order: ['script', 'template', 'style'] }],
      'vue/component-name-in-template-casing': ['error', 'PascalCase'],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // всегда последним: гасит правила, конфликтующие с Prettier
  prettier,
])
```

## Пресеты eslint-plugin-vue 10

| Пресет | Что включает | Кому |
|---|---|---|
| `flat/essential` | только то, что предотвращает баги и ошибки компиляции | легаси, поэтапный вход |
| `flat/strongly-recommended` | essential + единообразие читаемости (порядок блоков, атрибутов) | большинство проектов |
| `flat/recommended` | strongly-recommended + более строгие стилевые правила | новые проекты, UI-киты |

Легаси-ключи `plugin:vue/recommended` ушли вместе с eslintrc — только `flat/*`.

## vue-eslint-parser

Парсер приходит вместе с `eslint-plugin-vue` и уже прописан в пресетах. Руками его трогают в двух случаях: свой набор правил без пресета и TypeScript внутри SFC. Порядок важен: внешний парсер — `vue-eslint-parser`, внутренний (`languageOptions.parserOptions.parser`) — `tseslint.parser`.

```js
languageOptions: {
  parser: vueParser,
  parserOptions: { parser: tseslint.parser, sourceType: 'module' },
}
```

## Type-aware правила

`tseslint.configs.recommended` — правила на синтаксисе, быстрые. Правила, которым нужен вывод типов (например, `no-floating-promises`, `no-misused-promises`), включаются отдельно и стоят в 2–5 раз дороже по времени линта:

```js
...tseslint.configs.recommendedTypeChecked,
{
  languageOptions: {
    parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
  },
}
```

Включай точечно для `src/**` и не включай для конфигов и тестов — иначе `eslint .` на большом проекте идёт минутами.

## Prettier: без пересечений

```json
// .prettierrc.json
{
  "semi": false,
  "singleQuote": true,
  "printWidth": 100,
  "trailingComma": "all",
  "arrowParens": "always"
}
```

```text
# .prettierignore
dist
coverage
pnpm-lock.yaml
src/auto-imports.d.ts
```

- `eslint-config-prettier` — обязательный последний блок, отключает конфликтующие правила.
- `eslint-plugin-prettier` (форматирование «через» ESLint) не рекомендуется: медленно, шумные диффы, ошибки форматирования выглядят как ошибки линта.
- Форматные правила ESLint (`indent`, `quotes`, `semi`) вынесены в `@stylistic/eslint-plugin`, если Prettier почему-то не подходит.

## oxlint / oxfmt как альтернатива

| | ESLint + плагины | oxlint |
|---|---|---|
| Язык | JS (Node) | Rust |
| Скорость | базовые правила — ок, type-aware — медленно | в разы быстрее, часто десятки раз |
| Type-aware | да | нет (только синтаксис + часть семантики) |
| Плагины Vue | полный `eslint-plugin-vue` | базовый набор правил Vue |
| Экосистема правил | огромная | уже широкая, но меньше |

Рабочая схема 2026: `oxlint` первым проходом за миллисекунды (быстрая обратная связь в редакторе и pre-commit), `eslint` — в CI для type-aware и vue-специфики. `oxfmt` (0.82, ещё 0.x) — Rust-форматтер, совместимый по духу с Prettier; в прод-пайплайн без проверки диффов не ставь.

## Редактор

```json
// .vscode/settings.json
{
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": { "source.fixAll.eslint": "explicit" },
  "eslint.validate": ["javascript", "typescript", "vue"]
}
```

В ESLint 10 плоский конфиг — дефолт, флаг `eslint.useFlatConfig` больше не нужен. Если редактор не видит конфиг — проверь, что расширение ESLint запущено в воркспейсе, а не в родительской папке.

## Скрипты

```json
{
  "scripts": {
    "lint": "eslint . --fix",
    "lint:check": "eslint . --max-warnings=0",
    "format": "prettier --write src/",
    "format:check": "prettier --check src/",
    "type-check": "vue-tsc --build"
  }
}
```

`--max-warnings=0` в CI — иначе предупреждения копятся годами и линтер перестают читать.

> [!tip] Порядок проверок в CI: `lint` → `type-check` → `test` → `build`. Линт дешевле всех и падает быстрее, экономя минуты сборки.

## Связанное

[[Git Hooks (Husky, lint-staged)]]
[[vue-tsc (Type Checking)]]
[[Vue Language Tools (Volar)]]
[[Monorepo (pnpm workspace, Turborepo)]]
[[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]]
