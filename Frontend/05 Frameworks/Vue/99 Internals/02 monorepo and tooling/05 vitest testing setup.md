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

# Vitest Testing Setup

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · index.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/index.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## Концепция и Архитектура (Mental Model)

- **`vitest.config.ts` + `vitest.workspace.ts`:** у каждого пакета свой набор тестов, резолв идёт по алиасам на `packages/*/src`.
- **Окружение задаётся по пакету:** `reactivity` и `compiler-core` — Node без DOM, `runtime-dom` — `jsdom` (прагма `@vitest-environment jsdom` в шапке файла).
- **Трансформация через esbuild,** а не Babel: тесты идут по тем же исходникам, что и сборка, отдельного пайплайна нет.
- **Проверка утечек:** тесты запускаются с `--expose-gc`, после размонтирования дергают `global.gc()` и проверяют, что связи `targetMap` собраны.
- **Планировщик** тестируется `vi.useFakeTimers()`, компилятор — снапшотами (`toMatchSnapshot`) AST и сгенерированного JS.

## Визуализация (Mermaid)

```mermaid
graph TD
    subgraph "Vitest Workspaces"
        V["vitest.workspace.ts"] --> R["@vue/reactivity / tests"]
        V --> RC["@vue/runtime-core / tests"]
        V --> RD["@vue/runtime-dom / tests"]
        V --> C["@vue/compiler-core / tests"]
    end

    subgraph "Environments"
        RC --> EnvNode["Node.js (jsdom/happy-dom disabled)"]
        R --> EnvNode
        C --> EnvNode
        RD --> EnvBrowser["JSDOM / Happy DOM"]
    end
```

## Ссылки на исходный код
- `vitest.config.ts` в корне проекта (базовые настройки).
- `vitest.workspace.ts` — конфигурация для монорепозитория.
- `packages/*/tests/` — директории с тестами (unit-тесты лежат рядом с исходниками, но в папке `__tests__` или `tests`).
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

Настройка тестовой среды во Vue разбита по пакетам. Не всем пакетам нужен DOM. Например, реактивность (`@vue/reactivity`) и компилятор (`@vue/compiler-core`) — это чистый JavaScript/TypeScript. Выполнять их в тяжелом JSDOM (симуляторе браузера) бессмысленно и медленно.

Пример подхода (в конфигурации Vitest):

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Включаем изоляцию для чистых стейтов
    isolate: true,
    // Настраиваем алиасы, чтобы тесты резолвили TS-исходники из монорепы
    alias: {
      '@vue/shared': '/packages/shared/src/index.ts',
      // ...
    }
  }
})
```

Тестирование `runtime-dom` требует JSDOM. В Vitest это настраивается прямо в конфиге конкретного workspace или через прагмы в начале файла:
```typescript
// packages/runtime-dom/__tests__/patchAttrs.spec.ts
/**
 * @vitest-environment jsdom
 */
import { patchAttr } from '../src/modules/attrs'

describe('patchAttrs', () => {
  it('should set element attribute', () => {
    const el = document.createElement('div')
    patchAttr(el, 'id', null, 'test')
    expect(el.id).toBe('test')
  })
})
```

## Оптимизации и Edge Cases (Подводные камни)

- **Проверка Memory Leaks (Утечек памяти):** В системе реактивности Vue активно используются структуры `WeakMap` для хранения связей (Proxy -> Target). Для тестирования того, что сборщик мусора (GC) действительно очищает память при удалении компонента, используются специальные тесты, которые триггерят `global.gc()` (запуск Node.js с флагом `--expose-gc`) и проверяют объем памяти.
- **Mocking Таймеров:** Для тестирования планировщика Vue (Scheduler), который управляет очередями рендеринга (`nextTick`), Vitest предоставляет `vi.useFakeTimers()`. Это позволяет синхронно "перематывать" время и тестировать асинхронный процесс обновления DOM без реальных задержек (flaky tests).
- **Snapshot Testing в компиляторе:** Пакеты `compiler-core` и `compiler-dom` активно используют `expect().toMatchSnapshot()` для проверки сгенерированного AST (Абстрактного синтаксического дерева) и финального JS-кода. Это лучший способ поймать регрессию в генераторе кода.
