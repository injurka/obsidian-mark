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

# Генерация Source Maps (Source Map Generation)

> Версия исходников · [Vue 3.5.47 · codegen.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **`CodegenContext.push(code, node?)`** — единственная точка записи: дописывает строку, вызывает `map.addMapping({ source: filename, original: node.loc.start, generated: { line, column } })` и двигает счётчики через `advancePositionWithMutation`.
- **Индексация:** `source-map-js` работает с 0-based колонками, AST `loc` — с 1-based, поэтому из `column` вычитается 1.
- **Точность:** для `SIMPLE_EXPRESSION` маппинг посимвольный, для составных узлов (`v-if` + `v-for`) — только на открывающий тег, так как структура JS-вызова не соответствует HTML.
- **Пропуск:** `locStub` и узлы без `loc` не маппятся; при `sourceMap: false` поле `map` не создаётся вовсе.
- **Цена:** генерация карт замедляет сборку и держит массив маппингов в памяти, поэтому в production её часто отключают.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Парсер"] -->|"loc: start, end, source"| B["AST-узел"]
    B --> C["Codegen Context"]
    C -->|"push(code, node)"| D{"Есть loc?"}
    D -->|"да"| E["Map Generator"]
    E --> F["Маппинг gen -> orig"]
    F --> G["Дописать код"]
    D -->|"нет"| G
    G --> H["Итоговый JS"]
    F --> I["Итоговый .map"]
```

## Ссылки на исходный код

- **Контекст Codegen:** [`packages/compiler-core/src/codegen.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts) (Интерфейс `CodegenContext` и свойство `map`)
- **Утилиты для позиций:** [`packages/compiler-core/src/ast.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts) (Интерфейс `SourceLocation`)

## Разбор реализации (Code Deep Dive)

В `CodegenContext` есть функция `push`, которая отвечает за добавление строк в итоговый бандл.

```typescript
// Упрощенная выдержка из compiler-core/src/codegen.ts
import { SourceMapGenerator } from 'source-map-js'

export function createCodegenContext(
  ast: RootNode,
  { sourceMap, filename = 'template.vue.html' }: CodegenOptions
): CodegenContext {
  const context = {
    code: '',
    column: 1, // Текущая колонка сгенерированного кода
    line: 1,   // Текущая строка сгенерированного кода
    offset: 0,
    map: sourceMap ? new SourceMapGenerator() : undefined,

    push(code: string, node?: CodegenNode) {
      context.code += code

      if (context.map && node && node.loc && node.loc !== locStub) {
        // Добавляем маппинг, если у узла есть оригинальная локация
        context.map.addMapping({
          source: filename,
          original: {
            line: node.loc.start.line,
            column: node.loc.start.column - 1 // source-map-js ожидает 0-indexed колонки
          },
          generated: {
            line: context.line,
            column: context.column - 1
          }
        })
      }
      advancePositionWithMutation(context, code) // Сдвигаем счетчики line/column
    }
  }
  return context
}
```

Когда `codegen` обходит AST дерево (на этапе `genNode`), он постоянно вызывает `push(code, node)`. Это синхронно строит и JS-строку, и Source Map.

## Оптимизации и Edge Cases (Подводные камни)

1. **Overhead Source Maps:** Генерация карт замедляет сборку (в среднем на 10-20%) и потребляет много памяти, так как `SourceMapGenerator` держит огромный массив маппингов. В production-режиме (когда вы делаете `npm run build`), генерация Source Maps для шаблонов часто отключается (или не заливается на сервер) для ускорения CI/CD.
2. **Точность маппингов:** Для `SIMPLE_EXPRESSION` (например, выражений интерполяции `{{ a + b }}`) компилятор маппит позицию с точностью до символа. Для сложных узлов (например, компонента с `v-if` и `v-for`) маппинг может указывать только на открывающий тег, так как структура VNode-вызова в JS слишком отличается от HTML.
3. **Ложные позитивы (Blank spaces):** Если плагин трансформации создает виртуальный узел (которого не было в оригинальном шаблоне, например `Fragment` или `createCommentVNode`), ему не назначается `loc` (или назначается "пустая" локация). `push` проигнорирует такой узел, и отладчик Chrome не попытается "прыгнуть" на несуществующую строчку в шаблоне.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
