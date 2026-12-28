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

# Справочник типов AST-узлов (AST Node Types Reference)

> Версия исходников · [Vue 3.5.47 · ast.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Числовой `const enum NodeTypes`:** `ROOT=0`, `ELEMENT=1`, `TEXT=2`, `COMMENT=3`, `SIMPLE_EXPRESSION=4`, `INTERPOLATION=5`, `ATTRIBUTE=6`, `DIRECTIVE=7`, далее codegen-типы (`COMPOUND_EXPRESSION=8`, `IF=9`, `IF_BRANCH=10`, `FOR=11`, `TEXT_CALL=12`, `VNODE_CALL=13`, `JS_CALL_EXPRESSION=14`); значения инлайнятся при сборке, сравнение целочисленное.
- **Общий контракт:** у каждого узла есть `type` и `loc: SourceLocation`; `ElementNode` дополнительно несёт `ns` (`HTML|SVG|MATHML`), `tag`, `tagType` (`ELEMENT|COMPONENT|SLOT|TEMPLATE`), `props`, `children`.
- **`codegenNode` — мост между деревьями:** на парсинге `undefined`, на фазе transform заполняется JS-узлом (`VNodeCall`, `CacheExpression`, …); `generate` обходит только его.
- **Мутация вместо второго дерева:** отдельный JS AST не строится — узлы шаблона получают `codegenNode`, что экономит память и один полный обход.

## Визуализация (Mermaid)

```mermaid
classDiagram
    class Node {
        +NodeTypes type
        +SourceLocation loc
    }
    class RootNode {
        +NodeTypes.ROOT type
        +Node[] children
    }
    class ElementNode {
        +NodeTypes.ELEMENT type
        +ElementTypes tagType
        +string tag
        +Node[] children
        +AttributeNode|DirectiveNode[] props
    }
    class DirectiveNode {
        +NodeTypes.DIRECTIVE type
        +string name
        +ExpressionNode exp
        +ExpressionNode arg
    }
    class InterpolationNode {
        +NodeTypes.INTERPOLATION type
        +ExpressionNode content
    }

    Node <|-- RootNode
    Node <|-- ElementNode
    Node <|-- DirectiveNode
    Node <|-- InterpolationNode
```

## Ссылки на исходный код

- **NodeTypes enum:** [`packages/compiler-core/src/ast.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts)
- **Фабрики узлов:** [`packages/compiler-core/src/ast.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts) (функции `createRoot`, `createVNodeCall` и др.)

## Разбор реализации (Code Deep Dive)

Ядро определяет `NodeTypes` как `const enum`. При сборке TypeScript компилятор заинлайнит (inline) эти значения как константы, что исключает накладные расходы на чтение свойств объекта.

```typescript
// Упрощенная выдержка из compiler-core/src/ast.ts
export const enum NodeTypes {
  ROOT,                // 0
  ELEMENT,             // 1
  TEXT,                // 2
  COMMENT,             // 3
  SIMPLE_EXPRESSION,   // 4 (например, внутри {{ count }} или v-if="ok")
  INTERPOLATION,       // 5
  ATTRIBUTE,           // 6
  DIRECTIVE,           // 7
  // ... дальше JS/Codegen специфичные типы
  COMPOUND_EXPRESSION, // 8 (склеивание строк и выражений)
  IF,                  // 9 (v-if)
  IF_BRANCH,           // 10
  FOR,                 // 11 (v-for)
  TEXT_CALL,           // 12
  VNODE_CALL,          // 13 (Генерация createVNode)
  JS_CALL_EXPRESSION   // 14
}

// Интерфейс базового узла
export interface Node {
  type: NodeTypes
  loc: SourceLocation
}

// Пример ElementNode
export interface ElementNode extends Node {
  type: NodeTypes.ELEMENT
  ns: Namespace // HTML, SVG, MATHML
  tag: string
  tagType: ElementTypes // ELEMENT, COMPONENT, SLOT, TEMPLATE
  props: Array<AttributeNode | DirectiveNode>
  children: TemplateChildNode[]
  codegenNode: VNodeCall | SimpleExpressionNode | CacheExpression | undefined // Заполняется на фазе Transform
}
```

**Ключевой момент:** Поле `codegenNode` — это мост между Template AST и JavaScript AST. На этапе парсинга оно пустое (или `undefined`). На этапе трансформации оно заполняется JS-узлом (например, `VNodeCall`), который описывает, *как именно* этот элемент должен быть отрендерен в JavaScript коде. Генератор (`Codegen`) читает только `codegenNode`.

## Оптимизации и Edge Cases (Подводные камни)

1. **`codegenNode` вместо двух разных деревьев:** Вместо того чтобы строить совершенно новое JS AST дерево на основе Template AST, Vue мутирует Template AST, добавляя к узлам свойство `codegenNode`. Это радикально экономит память и время на обход (traversal), так как нет необходимости держать два массивных дерева в памяти сборщика.
2. **`COMPOUND_EXPRESSION`:** Для оптимизации конкатенации строк и выражений в шаблоне (например, `id="foo-{{ id }}"`) используется тип `COMPOUND_EXPRESSION`. Он позволяет сгенерировать единую JS-строку с конкатенацией (`"foo-" + _ctx.id`), избегая создания лишних VNode для текста.
3. **Location Tracking (Трекинг позиций):** Поле `loc` есть у каждого узла. Оно хранит координаты `(start, end, source)` из оригинальной строки шаблона. Это критически важно для Source Maps и для отображения понятных сообщений об ошибках парсинга прямо в терминале с указанием строки и колонки (через функцию `generateCodeFrame`). В production сборках рантайм-компилятора `loc` часто опускается для экономии памяти.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
