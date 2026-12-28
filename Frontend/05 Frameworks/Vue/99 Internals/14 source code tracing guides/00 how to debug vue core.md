---
type: internal
tags:
  - vue/internals
  - vue/internals/tracing
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Отладка Vue Core: Экосистема и Инструментарий

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · index.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/src/index.ts). Листинги упрощены для разбора. Пути в `dist` относятся к результатам локальной сборки.

## 1. Концепция и Архитектура (Mental Model)
- Монорепо на pnpm: у каждого пакета (`reactivity`, `runtime-core`, `compiler-core`) свои `__tests__` на Vitest — отладка начинается с изолированного `*.spec.ts` в нужном пакете.
- Брейкпоинты ставятся в `.ts` через source maps: `vitest --ui` либо VSCode debugger; браузерный путь — `pnpm build --sourcemap` и `global` (iife) билд.
- Форматы бандлов задаются в `scripts/build.js` / `rollup.config.js` (`global` iife, `esm-bundler`, `cjs`); выбранный формат определяет, что увидит отладчик.
- `__DEV__` — compile-time флаг: в prod-сборке ветки вырезаются rollup-replace, поведение отличается; prod-баг дебажить сборкой с `PROD=true`.
- В `esm-bundler` бандлер может вырезать часть кода tree-shaking'ом — для чистой трассировки брать `cjs`-тесты или `global`-скрипт.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[Клонирование vuejs/core] --> B[pnpm install]
    B --> C[Создание test.spec.ts в нужном пакете]
    C --> D{Тип отладки?}
    D -->|Unit Test| E[Vitest --ui / VSCode Debugger]
    D -->|Browser| F[Сборка с pnpm build --sourcemap]
    F --> G[Подключение в HTML через global build]
    E --> H[Трассировка TS-кода]
    G --> H
```

## 3. Ссылки на исходный код (Source Code References)
- Конфигурация тестов: `vitest.config.ts`
- Сборка бандлов: `scripts/build.js` / `rollup.config.js`
- Входные точки для браузера: [`packages/vue/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/src/index.ts)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
В `scripts/build.js` можно увидеть, как Vue генерирует различные форматы бандлов:
```typescript
// Упрощенный фрагмент scripts/build.js
const formats = {
  global: {
    file: `packages/vue/dist/vue.global.js`,
    format: 'iife'
  },
  esm: {
    file: `packages/vue/dist/vue.esm-bundler.js`,
    format: 'es'
  }
}
```
Для отладки в браузере мы собираем `global` билд с флагом sourcemap. Однако внутри команды мы предпочитаем писать изолированный тест в папке `packages/{module}/__tests__/` и использовать debugger:
```typescript
// packages/reactivity/__tests__/ref.spec.ts
import { ref, effect } from '../src'

test('debug reactivity', () => {
  const count = ref(0)
  effect(() => {
    debugger // <- Точка входа для IDE
    console.log(count.value)
  })
  count.value++
})
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Макросы и __DEV__ флаги:** В исходниках часто встречается `if (__DEV__)`. При сборке для production этот код вырезается через Rollup replace plugin. Если вы дебажите prod-баг, убедитесь, что собираете билд с `PROD=true`, иначе поведение может отличаться.
- **Tree-shaking в ESM:** При отладке через `esm-bundler` бандлеры (Vite/Webpack) могут вырезать часть кода. Для чистой трассировки лучше использовать `cjs` тесты или чистый `global` скрипт в браузере.
