---
type: internal
tags:
  - vue/internals
  - vue/internals/compiler
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Compiler Optimizations & Static Hoisting]]"
---

# Module Mode vs Function Mode

> Версия исходников · [Vue 3.5.47 · options.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/options.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Ветвление в `generate`:** `mode === 'module'` → `genModulePreamble` (`import { createVNode as _createVNode } from "vue"`, `export function render(...)`), иначе `genFunctionPreamble` (`const _Vue = Vue`, `const { ... } = _Vue`, `return function render(...)`).
- **Сигнатура рендера одинакова:** `render(_ctx, _cache)`; различаются только преамбула и способ экспорта.
- **Function mode** дополнительно оборачивает тело в `with (this) { ... }` — динамический скоуп вместо `_ctx.`-префиксов.
- **Цена `with`:** отключает strict mode, мешает оптимизации доступа к переменным в V8 и требует `new Function` — отсюда ограничения CSP (`script-src` без `unsafe-eval`).
- **Module mode** — основной путь SFC-сборки: статический импорт хелперов, tree-shaking, минификация имён.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Compiled Render String] --> B{Environment?}

    B -- Node.js / SFC Build (Module Mode) --> C["import { toDisplayString } from 'vue'"]
    C --> D["export function render(_ctx) { return _toDisplayString(_ctx.msg) }"]
    D --> E["Processed by Bundler (Vite)"]

    B -- Browser Runtime (Function Mode) --> F["const { toDisplayString } = Vue"]
    F --> G["return function render() { with(this) { return toDisplayString(msg) } }"]
    G --> H["Executed via new Function()"]
```

## Ссылки на исходный код

- **Опция mode:** [`packages/compiler-core/src/options.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/options.ts) (Свойство `mode: 'module' | 'function'`)
- **Кодогенератор Preamble:** [`packages/compiler-core/src/codegen.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts) (Разделение логики на `genModulePreamble` и `genFunctionPreamble`)

## Разбор реализации (Code Deep Dive)

В кодогенераторе есть явное разветвление логики на основе `options.mode`.

```typescript
// Упрощенная выдержка из compiler-core/src/codegen.ts
export function generate(
  ast: RootNode,
  options: CodegenOptions = {}
): CodegenResult {
  const context = createCodegenContext(ast, options)
  const { mode, push } = context

  // 1. Генерация Preamble
  if (mode === 'module') {
    genModulePreamble(ast, context, genScopeId)
    // Результат: import { createVNode as _createVNode } from "vue"
  } else {
    genFunctionPreamble(ast, context)
    // Результат: const _Vue = Vue; const { createVNode: _createVNode } = _Vue
  }

  // 2. Генерация функции рендера
  const functionName = `render`
  const args = ['_ctx', '_cache']

  if (mode === 'function') {
    // В Function mode добавляется глобальная обертка with(this)
    // И возвращается сама функция (чтобы new Function её вернула)
    push(`return function ${functionName}(${args.join(', ')}) {\n`)
    push(`  with (this) {\n  `) // <-- Магия динамического скоупа
  } else {
    // В Module mode это обычный экспорт
    push(`export function ${functionName}(${args.join(', ')}) {\n`)
  }

  // ... (генерация тела функции)
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Проблема `with (this)`:** В `Function Mode` использование конструкции `with` отключает строгий режим JS (Strict Mode) и замедляет выполнение (движок V8 не может оптимизировать доступ к переменным, так как не знает, есть ли `msg` внутри `this` (компонента) или это глобальная переменная). Именно поэтому `Module Mode` (сборка через SFC) всегда предпочтительнее и быстрее.
2. **Глобальный объект Vue:** В `Function Mode` компилятор ожидает, что глобальный объект `Vue` доступен в `window` (через `<script src="...vue.global.js">`), чтобы извлечь из него хелперы (например `Vue.createVNode`). В `Module Mode` он рассчитывает на механизм резолва путей бандлером (Vite/Rollup), поэтому генерирует `from "vue"`.
3. **Content Security Policy (CSP):** `Function Mode` использует `new Function()`, что трактуется браузерами как `eval()`. Если на сайте настроены строгие заголовки CSP (`script-src 'self'`), `Function Mode` просто упадет с ошибкой безопасности. `Module Mode` полностью CSP-совместим, так как отдает заранее скомпилированный код без динамической генерации функций.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
