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

# Трансформация выражений (Expression Transformation)

> Версия исходников · [Vue 3.5.47 · transformExpression.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/transformExpression.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Вход:** содержимое выражения — `SimpleExpressionNode` со строкой; на выходе — узел с префиксами (`CompoundExpression`/`SimpleExpression`).
- **Алгоритм (`processExpression`):** строка оборачивается в скобки и парсится `@babel/parser` (плагины `bigInt`, `optionalChaining`, `nullishCoalescingOperator`), обход — `estree-walker`.
- **Правила пропуска идентификатора:** статический ключ свойства (`obj.foo`, `{ foo: 1 }`), имя из `context.identifiers` (локальные `v-for`/`v-slot`/`script setup`), имя из белого списка глобалок (`isGloballyAllowed`: `Math`, `Date`, `parseInt`, …). Всё остальное переписывается в `_ctx.<name>`.
- **Обратная сборка:** модифицированный Babel AST конвертируется в узлы Vue, а не в строку через Babel generator.
- **Два режима:** `prefixIdentifiers: true` (сборка) — Babel; in-browser компилятор идёт через `with(this) { ... }`, что дешевле по размеру, но запрещено в strict mode и медленнее.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Выражение: count + item.id"] --> B{"Окружение?"}
    B -->|"браузерный билд"| C["Строка как есть, with(_ctx) в рантайме"]
    B -->|"Node, module mode"| D["@babel/parser"]
    D --> E["Обход AST"]
    E --> F{"Какой Identifier?"}
    F -->|"локальный v-for"| G["item.id"]
    F -->|"глобальный JS"| H["Math"]
    F -->|"данные компонента"| I["_ctx.count"]
    G --> J["Пересборка строки"]
    H --> J
    I --> J
    J --> K["Узел COMPOUND_EXPRESSION"]
```

## Ссылки на исходный код

- **Главный трансформер:** [`packages/compiler-core/src/transforms/transformExpression.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/transformExpression.ts)
- **Парсер выражений:** [`packages/compiler-core/src/babelUtils.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/babelUtils.ts) (используется `@babel/parser` для `parseExpression`)

## Разбор реализации (Code Deep Dive)

В функции `processExpression` строка прогоняется через Babel.

```typescript
// Упрощенная выдержка из compiler-core/src/transforms/transformExpression.ts
import { parse } from '@babel/parser'
import { walk } from 'estree-walker'

export function processExpression(
  node: SimpleExpressionNode,
  context: TransformContext
): ExpressionNode {
  // 1. Парсим строку выражения с помощью Babel
  const babelAST = parse(`(${node.content})`, {
    plugins: ['bigInt', 'optionalChaining', 'nullishCoalescingOperator']
  }).program.body[0].expression

  // 2. Обходим Babel AST
  walk(babelAST, {
    enter(babelNode, parent) {
      if (babelNode.type === 'Identifier') {
        const id = babelNode.name

        // Является ли идентификатор свойством объекта? (например, 'foo' в `obj.foo` или `{foo: 1}`)
        if (isStaticProperty(parent) && parent.property === babelNode) {
          return // Не трогаем ключи
        }

        // Является ли это локальной переменной v-for/v-slot?
        if (context.identifiers[id]) {
          return // Не трогаем (уже в скоупе)
        }

        // Является ли это JS-глобалкой? (Math, Array, Date)
        if (isGloballyAllowed(id)) {
          return // Не трогаем
        }

        // ВАЖНО: Если мы дошли сюда, значит это реактивное свойство компонента!
        // Переписываем Babel AST узел, добавляя префикс '_ctx.'
        replaceWithBabelNode(babelNode, createMemberExpression('_ctx', id))
      }
    }
  })

  // 3. Собираем обратно в COMPOUND_EXPRESSION для Vue Codegen
  return generateVueASTFromBabel(babelAST)
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Кеширование (Caching):** Парсинг через Babel стоит процессорного времени. Vue применяет кеширование результатов `processExpression` для часто повторяющихся простых выражений в рамках одной сборки (через механизм LRU кеша на уровне сборщика).
2. **Whitelist глобальных переменных (`isGloballyAllowed`):** В Vue жестко зашит список разрешенных JS-глобалок (около 40 штук: `Infinity`, `undefined`, `NaN`, `isFinite`, `isNaN`, `parseFloat`, `parseInt`, `decodeURI`, `Math`, `Date` и т.д.). Попытка использовать `window` или кастомный глобальный объект напрямую в шаблоне не сработает (сгенерируется `_ctx.window`), поэтому их нужно маппить в `setup()` или добавлять в `app.config.globalProperties`.
3. **`prefixIdentifiers: true`:** Вся эта сложная логика активируется флагом `prefixIdentifiers`. В режиме Node.js/Vite он всегда `true`. В браузере (CDN-билд) он `false`, так как втягивать Babel в браузер безумие. Там работает старый-добрый (и ругаемый) `with(this)`, который автоматически ищет переменные в объекте компонента на уровне JS-движка.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
