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

# PNPM Workspaces & Monorepo Graph

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · package.json](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/package.json).

## Концепция и Архитектура (Mental Model)

- **`pnpm-workspace.yaml`**: `packages: ['packages/*']`; внутренние зависимости объявляются протоколом `workspace:*` в `packages/*/package.json`, при publish PNPM подставляет реальные версии.
- **Жёсткая изоляция:** у каждого пакета свой `node_modules` из симлинков, поэтому «фантомные» зависимости (импорт без объявления) не резолвятся.
- **Граф ациклический:** `vue → runtime-dom | compiler-dom | compiler-sfc`, `runtime-dom → runtime-core → reactivity`, все → `shared`; `reactivity` не зависит ни от чего, кроме `shared`.
- **Порядок сборки топологический:** `scripts/build.js` обходит граф, либо `pnpm run build --filter @vue/runtime-dom...` (многоточие тянет зависимости).
- **Общие `devDependencies`** (Rollup, TypeScript, Vitest) лежат один раз в корне и резолвятся дочерними пакетами вверх по workspace.

## Визуализация (Mermaid)

```mermaid
graph TD
    subgraph "Core Packages (pnpm workspace)"
        V["vue"] --> RDOM["@vue/runtime-dom"]
        V --> CDOM["@vue/compiler-dom"]
        V --> CSFC["@vue/compiler-sfc"]

        RDOM --> RCORE["@vue/runtime-core"]
        RDOM --> SH["@vue/shared"]

        CDOM --> CCORE["@vue/compiler-core"]
        CDOM --> SH

        RCORE --> REA["@vue/reactivity"]
        RCORE --> SH

        CCORE --> SH

        CSFC --> CCORE
        CSFC --> CDOM
        CSFC --> SH
    end

    style V fill:#42b883,stroke:#35495e,stroke-width:2px,color:#fff
    style REA fill:#ff9c00,stroke:#333,color:#fff
```

## Ссылки на исходный код
- `pnpm-workspace.yaml` — определение рабочих пространств.
- `package.json` в корне — скрипты сборки и управления.
- `packages/*/package.json` — конфигурация отдельных пакетов с использованием `workspace:*`.
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

Внутри `pnpm-workspace.yaml` мы видим:
```yaml
packages:
  - 'packages/*'
```

При этом внутренние зависимости между пакетами резолвятся через протокол `workspace:*`. Это гарантирует, что локальная сборка всегда использует актуальный код из соседних директорий, а не скачивает его из реестра.

Пример из [`packages/runtime-dom/package.json`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/package.json):
```json
{
  "name": "@vue/runtime-dom",
  "dependencies": {
    "@vue/runtime-core": "workspace:*",
    "@vue/shared": "workspace:*"
  }
}
```
При публикации (publish) PNPM автоматически заменяет `workspace:*` на актуальные версии пакетов.

Для сборки используется кастомный скрипт `scripts/build.js`, который обходит графы зависимостей и вызывает сборку пакетов в правильном порядке (топологическая сортировка), либо используются встроенные фильтры PNPM: `pnpm run build --filter @vue/runtime-dom...` (знак `...` включает все зависимости пакета).

## Оптимизации и Edge Cases (Подводные камни)

- **Фантомные зависимости (Phantom Dependencies):** PNPM использует симлинки. Если `@vue/runtime-core` нужен `lodash`, он должен быть явно указан. Иначе Node.js его не найдет. Это жестко дисциплинирует поддержание корректных `package.json`.
- **Hoisting (Поднятие зависимостей):** В корне `package.json` есть `devDependencies` (Rollup, TypeScript, Vitest), которые нужны всем пакетам. Благодаря PNPM, они устанавливаются один раз в корень, а дочерние пакеты имеют к ним доступ (через настройку `.npmrc` или механизмы локального резолва), что радикально экономит место и время `pnpm install`.
