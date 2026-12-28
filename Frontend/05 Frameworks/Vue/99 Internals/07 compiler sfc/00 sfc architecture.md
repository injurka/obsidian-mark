---
type: internal
tags:
  - vue/internals
  - vue/internals/sfc
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[SFC]]"
---

# SFC Compiler Architecture

> Версия исходников · [Vue 3.5.47 · parse.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **`parse` → `SFCDescriptor`:** поля `filename`, `source`, `template`, `script`, `scriptSetup`, `styles[]`, `customBlocks[]`, `cssVars[]`, `slotted`, `shouldForceReload`.
- **Три подкомпилятора:** `compileScript` (Babel → биндинги + трансформация макросов), `compileTemplate` (получает `bindings`), `compileStyle` (PostCSS: scoped, modules, v-bind).
- **Связывание блоков:** `bindings` из `compileScript` определяют, как шаблон обращается к переменным — напрямую через замыкание (inline-режим) или через `__props`/`__ctx`.
- **Inline-режим:** в production `compileScript` и `compileTemplate` объединяются, рендер-функция кладётся внутрь `setup()` — Proxy-обёртка `setupState` уходит с горячего пути.
- **Кэш AST:** при HMR перекомпилируется только изменённый блок, дескриптор предыдущей сборки используется для сравнения.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[SFC Raw Code] --> B[parse]
    B --> C(SFCDescriptor)
    C --> D[compileScript]
    C --> E[compileTemplate]
    C --> F[compileStyle]

    D -->|Babel AST/Transform| G(Script Block)
    D -.->|Bindings/Macros| E

    F -->|PostCSS| H(Style Block CSS)
    F -.->|CSS Vars injection| D

    E -->|compiler-core/dom| I(Render Function Code)

    G --> J[SFC Facade Module]
    H --> J
    I --> J
    J --> K[Final Bundled JS/CSS]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/parse.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts) — парсер исходного `.vue` файла.
- [`packages/compiler-sfc/src/compileScript.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileScript.ts) — компиляция `<script setup>` и макросов.
- [`packages/compiler-sfc/src/compileTemplate.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileTemplate.ts) — обертка над `@vue/compiler-dom` для шаблонов.
- [`packages/compiler-sfc/src/compileStyle.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileStyle.ts) — скоупинг и CSS Variables (PostCSS).

## 4. Разбор реализации (Code Deep Dive)
Процесс сборки начинается с функции `parse`.
Она возвращает `SFCDescriptor` — структуру данных, описывающую все блоки:

```typescript
export interface SFCDescriptor {
  filename: string
  source: string
  template: SFCTemplateBlock | null
  script: SFCScriptBlock | null
  scriptSetup: SFCScriptBlock | null
  styles: SFCStyleBlock[]
  customBlocks: SFCBlock[]
  cssVars: string[]
  slotted: boolean
  shouldForceReload: (prevImports: Record<string, ImportBinding>) => boolean
}
```

Далее бандлер (Vite/Webpack) вызывает `compileScript`, который парсит JavaScript/TypeScript с помощью Babel, извлекает биндинги (Bindings) — переменные и функции, объявленные на верхнем уровне `<script setup>`. Эти биндинги затем передаются в `compileTemplate`. Шаблон компилируется с учетом того, что переменные лежат в замыкании (в режиме `inline` рендера) или обращаются через `__props` / `__ctx`.

```typescript
// compileScript.ts (упрощенно)
export function compileScript(
  sfc: SFCDescriptor,
  options: SFCScriptCompileOptions
): SFCScriptBlock {
  const scriptAst = babelParse(sfc.scriptSetup.content);
  const bindings = analyzeBindings(scriptAst); // 'msg': SetupBinding

  // Трансформация макросов (defineProps, etc.)
  const content = transformMacros(scriptAst);

  return {
    ...sfc.scriptSetup,
    content,
    bindings // Передаются дальше в compileTemplate
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Inline Rendering (Vite/Rollup)**: В production-сборке `compileScript` и `compileTemplate` объединяются. Рендер-функция инлайнится прямо в scope `<script setup>`, что позволяет избегать накладных расходов на создание объекта `setup()` и использование `Proxy` для доступа к переменным. Компонент обращается к реактивным переменным напрямую через замыкание.
- **Кэширование AST**: Чтобы не парсить один и тот же файл много раз (например, при HMR), `compiler-sfc` кэширует AST блоков. Если изменился только `<template>`, скрипт не перекомпилируется.
- **Babel vs SWC/Esbuild**: Vue исторически использует `@babel/parser` для `<script setup>`, так как он написан на JS, легко интегрируется в браузер (для In-browser компиляции, например в REPL) и позволяет гибко манипулировать AST при обработке макросов вроде `defineProps`.

## Связанное

- [[SFC]] — канон темы
