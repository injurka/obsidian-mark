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

# Пайплайн Компилятора (Compiler Pipeline)

> Версия исходников · [Vue 3.5.47 · compile.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Три фазы в одной функции:** `baseCompile` = `baseParse` → `transform` → `generate`; каждая фаза получает расширенную копию `options`.
- **Точки расширения:** `getBaseTransformPreset(prefixIdentifiers)` возвращает `[nodeTransforms, directiveTransforms]`, к которым дописываются `options.nodeTransforms`/`options.directiveTransforms` — так `compiler-dom` и `compiler-ssr` собирают свои компиляторы, не трогая парсер.
- **Мутабельность:** `transform` правит AST in-place, `generate` читает `codegenNode`, а не исходное дерево шаблона.
- **Возврат:** `CodegenResult` = строка кода + `ast` (+ `map` при включённом `sourceMap`); AST остаётся доступен инструментам (Volar, линтерам).
- **Инвариант изоляции:** `compiler-core` не обращается к DOM API, поэтому работает в Node, в браузере и в воркерах.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Template String] -->|Parse| B[Template AST]
    B -->|Transform| C["Transformed AST / JavaScript AST"]

    subgraph TransformPhase ["Transform Phase"]
    direction TB
    T1[Node Traversal] --> T2[Apply Directives]
    T2 --> T3[Static Analysis & Hoisting]
    T3 --> T4[Inject Patch Flags & Block Tree]
    end

    C -.-> TransformPhase
    TransformPhase -.-> C

    C -->|Generate| D[Render Function Code String]
```

## Ссылки на исходный код

- **Входная точка:** [`packages/compiler-core/src/compile.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts)
- **Парсер:** [`packages/compiler-core/src/parser.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/parser.ts)
- **Трансформер:** [`packages/compiler-core/src/transform.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transform.ts)
- **Кодогенератор:** [`packages/compiler-core/src/codegen.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts)

## Разбор реализации (Code Deep Dive)

Пайплайн инкапсулирован в функцию `baseCompile`.

```typescript
// Упрощенная выдержка из compiler-core/src/compile.ts
export function baseCompile(
  template: string | RootNode,
  options: CompilerOptions = {}
): CodegenResult {
  // 1. Parse
  const ast = isString(template) ? baseParse(template, options) : template

  // 2. Transform
  const [nodeTransforms, directiveTransforms] =
    getBaseTransformPreset(options.prefixIdentifiers)

  transform(
    ast,
    extend({}, options, {
      prefixIdentifiers,
      nodeTransforms: [
        ...nodeTransforms,
        ...(options.nodeTransforms || []) // Инъекция платформозависимых плагинов
      ],
      directiveTransforms: extend(
        {},
        directiveTransforms,
        options.directiveTransforms || {}
      )
    })
  )

  // 3. Generate
  return generate(
    ast,
    extend({}, options, {
      prefixIdentifiers
    })
  )
}
```

**Ключевые моменты:**
- `baseCompile` — это ядро. Пакеты уровня выше (как `compiler-dom`) экспортируют свои обертки над `baseCompile`, прокидывая платформо-зависимые `nodeTransforms` (например, для обработки `<transition>` или специфичных HTML-атрибутов).
- Пайплайн работает мутабельно. `transform` модифицирует AST "на месте" (in-place) для экономии памяти и GC.

## Оптимизации и Edge Cases (Подводные камни)

1. **Мономорфные AST Узлы:** Объекты AST создаются с предсказуемой "формой" (shape). Используются фабричные функции (например, `createVNodeCall`), чтобы движки V8/SpiderMonkey могли эффективно оптимизировать доступ к свойствам классов через Hidden Classes.
2. **Память и GC:** Вместо создания множества промежуточных копий AST, фаза `transform` использует паттерн Visitor (визитор), мутируя существующие узлы. Это снижает давление на сборщик мусора (Garbage Collector) во время сборки больших проектов.
3. **Разделение среды:** Компилятор спроектирован так, чтобы работать в браузере (через `new Function`), в Node.js и даже в воркерах (например, Vite/Rollup плагины). Это накладывает ограничения: компилятор не должен зависеть от DOM API, поэтому `compiler-core` абстрактен и чист от платформенных зависимостей.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
