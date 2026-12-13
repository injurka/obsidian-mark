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

# Статический анализ и Хоистинг (Static Hoisting)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Две ступени:** сначала `getConstantType(node)` выставляет `ConstantTypes` (`NOT_CONSTANT` → `CAN_SKIP_PATCH` → `CAN_HOIST` → `CAN_STRINGIFY`), затем `hoistStatic` обходит дерево и поднимает всё, что ≥ `CAN_HOIST`.
- **Механика:** `context.hoist(exp)` кладёт выражение в `context.hoists` и возвращает `_hoisted_N`; обход внутрь статического узла прекращается (`return false`).
- **Результат в коде:** `const _hoisted_1 = createElementVNode("div", ...)` на уровне модуля; VNode создаётся один раз и переиспользуется между рендерами.
- **`HOISTED = -1`:** флаг на поднятом VNode заставляет `patch` выйти до сравнения пропсов и детей (diff bailout).
- **Частичный хоистинг:** у динамического элемента поднимается только статический объект пропсов (`_hoisted_props`), сам элемент остаётся в рендер-функции; `CAN_STRINGIFY` дополнительно схлопывает поддерево в `innerHTML`-строку.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Template: <div><span class='icon'></span><p>{{ msg }}</p></div>"]
    
    A --> B[Transform Phase]
    B --> C{Is Node Static?}
    
    C -- Yes (span.icon) --> D[Extract node to Hoists Array in Context]
    D --> E[Replace node with _hoisted_1 reference]
    
    C -- No (p{{msg}}) --> F[Keep dynamic codegen node]
    
    E & F --> G[Codegen Phase]
    
    G --> H[Module Root]
    H --> I["const _hoisted_1 = createElementVNode('span', {class: 'icon'}, null, -1)"]
    H --> J["export function render() { ... }"]
    J --> K["return createElementBlock('div', null, [ _hoisted_1, createElementVNode('p', msg) ])"]
```

## Ссылки на исходный код

- **Флаги статики:** `packages/compiler-core/src/ast.ts` (перечисление `ConstantTypes`)
- **Хоистинг:** `packages/compiler-core/src/transforms/hoistStatic.ts`

## Разбор реализации (Code Deep Dive)

Процесс двухэтапный: сначала каждому узлу присваивается уровень константности (ConstantType), затем происходит сам хоистинг.

Уровни константности (`ConstantTypes`):
1. `NOT_CONSTANT`: Динамический узел.
2. `CAN_SKIP_PATCH`: Может пропустить патчинг атрибутов, но сами дети динамические.
3. `CAN_HOIST`: Может быть полностью вынесен (hoisted).
4. `CAN_STRINGIFY`: Высший уровень. Можно превратить в сырую HTML строку (Static String Hoisting).

```typescript
// Упрощенная выдержка из compiler-core/src/transforms/hoistStatic.ts

export function hoistStatic(root: RootNode, context: TransformContext) {
  walk(
    root,
    context,
    // Эта функция рекурсивно проверяет дерево
    (node, context) => {
      if (node.type === NodeTypes.ELEMENT) {
        // Проверяем, статичен ли узел (нет v-bind, v-if, {{}} внутри)
        const constantType = getConstantType(node, context)
        
        if (constantType >= ConstantTypes.CAN_HOIST) {
          // 1. Генерируем VNode вызов для этого узла
          const codegenNode = context.hoist(node.codegenNode!)
          
          // 2. Заменяем оригинальный codegenNode ссылкой на поднятую переменную
          // Это генерирует JS-узел типа `_hoisted_N`
          node.codegenNode = codegenNode
          
          return false // Останавливаем обход внутрь (всё дерево уже статично)
        }
      }
      return true
    }
  )
}

// В TransformContext:
function hoist(exp: string | ExpressionNode) {
  context.hoists.push(exp)
  const identifier = createSimpleExpression(
    `_hoisted_${context.hoists.length}`
  )
  return identifier
}
```

**Патч-флаг `HOISTED`:**
Даже если узел закеширован, Vue добавляет ему `patchFlag: -1` (символизирующий `HOISTED`). Рантайм VDOM-алгоритм (в функции `patch`) видит этот флаг и вообще не пытается диффить (сравнивать) свойства или детей этого VNode.

## Оптимизации и Edge Cases (Подводные камни)

1. **Static Props Hoisting:** Даже если элемент динамический (например, `<div :id="id" class="foo">`), но часть его пропсов статична (`class="foo"`), Vue "поднимет" только объект пропсов: `const _hoisted_props = { class: "foo" }`. Это тоже экономит GC.
2. **Stringification (Ультра-оптимизация):** Если компилятор видит подряд 20 статических элементов, он не просто поднимает их как 20 VNodes. Он сжимает их в *одну* гигантскую HTML-строку и поднимает ее (`_createStaticVNode("<div...</div>")`). В рантайме это парсится браузером через `innerHTML` за одну микросекунду, обходя JS-интерпретатор. Это делает Vue 3 сравнимым по скорости с Vanilla JS на статичных кусках.
3. **Bailouts (Отказ от хоистинга):** Узлы с директивой `ref` не хоистятся, так как `ref` должен биндиться к контексту конкретного инстанса при рендере. Также элементы внутри `<template v-for>` хоистятся не глобально, а на уровень блока цикла (чтобы избежать шеринга одного VNode между разными итерациями цикла, что сломает DOM-дерево).

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
