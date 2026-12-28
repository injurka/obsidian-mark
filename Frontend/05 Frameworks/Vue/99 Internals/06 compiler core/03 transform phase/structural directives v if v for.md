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

# Структурные директивы (v-if / v-for)

> Версия исходников · [Vue 3.5.47 · vIf.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vIf.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Structural transform:** `createStructuralDirectiveTransform(/^(if|else|else-if)$/)` перехватывает директиву до общего `transformElement`.
- **`v-if` (Enter):** создаётся `IfBranch`, затем `IfNode` с `branches: [branch]`, и `context.replaceNode(ifNode)` подменяет элемент в родителе.
- **`v-else-if`/`v-else`:** узел сам не трансформируется — ищется предыдущий сиблинг типа `IF` (скан назад по `context.parent.children`), ветка добавляется в `branches`, текущий узел удаляется через `context.removeNode()`.
- **Codegen `v-if`:** вложенные тернарники; финальный `else` — `createCommentVNode("v-if", true)` (плейсхолдер для гидратации).
- **`v-for`:** оборачивается в `ForNode` (`source`, `valueAlias`, `keyAlias`, `value`) и генерирует `renderList(source, (item, index) => ...)`; `Fragment` получает флаг `KEYED_FRAGMENT` или `UNKEYED_FRAGMENT`.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Template AST] --> B{Node has v-if?}

    B -- Yes --> C[Create IF_NODE]
    C --> D[Create IF_BRANCH_NODE for v-if]
    D --> E[Move Element into IF_BRANCH_NODE]
    C --> F[Replace Element in parent with IF_NODE]

    B -- No --> G{Node has v-else?}
    G -- Yes --> H[Find preceding IF_NODE in siblings]
    H --> I[Create IF_BRANCH_NODE for v-else]
    I --> J[Append branch to IF_NODE]
    J --> K[Remove v-else Element from parent's children]
```

## Ссылки на исходный код

- **Трансформация v-if:** [`packages/compiler-core/src/transforms/vIf.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vIf.ts) (функции `transformIf`, `createIfBranch`, `createCodegenNodeForBranch`)
- **Трансформация v-for:** [`packages/compiler-core/src/transforms/vFor.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vFor.ts)

## Разбор реализации (Code Deep Dive)

В `transformIf` компилятор проверяет узлы на наличие директив `v-if`, `v-else-if` и `v-else`.

```typescript
// Упрощенная выдержка из compiler-core/src/transforms/vIf.ts
export const transformIf = createStructuralDirectiveTransform(
  /^(if|else|else-if)$/,
  (node, dir, context) => {
    // 1. Enter Phase (срабатывает, когда встречаем v-if)

    if (dir.name === 'if') {
      // Создаем новую ветку (branch)
      const branch = createIfBranch(node, dir)
      // Создаем корневой IfNode, который обернет ветку
      const ifNode = {
        type: NodeTypes.IF,
        branches: [branch],
        loc: node.loc
      }
      // ЗАМЕНЯЕМ текущий узел в родителе на ifNode
      context.replaceNode(ifNode)
    } else {
      // Для v-else-if и v-else
      // Находим предыдущего сиблинга, который должен быть IF_NODE
      const siblings = context.parent!.children
      let i = siblings.indexOf(node)
      while (i-- >= -1) {
        const sibling = siblings[i]
        if (sibling && sibling.type === NodeTypes.IF) {
          // Добавляем эту ветку в найденный IF_NODE
          sibling.branches.push(createIfBranch(node, dir))
          // УДАЛЯЕМ текущий узел (он теперь живет внутри ifNode)
          context.removeNode()
          break
        }
      }
    }

    // 2. Exit Phase
    return () => {
      // Здесь, когда все дети трансформированы, мы собираем codegenNode.
      // v-if/v-else компилируются во вложенные тернарные операторы:
      // condition1 ? renderBranch1() : (condition2 ? renderBranch2() : createCommentVNode())
    }
  }
)
```

**Особенности генерации кода (Codegen) для v-for:**

Для `v-for` генерируется вызов вспомогательной функции `renderList(source, iterator)`.
```typescript
// Шаблон: <div v-for="item in list" :key="item.id">{{ item }}</div>
// JS код сгенерированный Codegen (упрощенно):
(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.list, (item) => {
  return (openBlock(), createElementBlock("div", { key: item.id }, toDisplayString(item), 1 /* TEXT */))
}), 128 /* KEYED_FRAGMENT */))
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Взаимодействие `v-if` и `v-for`:** В Vue 2 `v-for` имел больший приоритет, чем `v-if`, что приводило к неочевидным багам (скрытый цикл, если условие `v-if` ложно). Во Vue 3 **`v-if` имеет высший приоритет**. Если они на одном элементе, `v-if` оборачивает элемент *до* `v-for`, и поэтому `v-if` не имеет доступа к переменным `v-for` (возникнет ошибка компилятора). Для обхода используется `<template v-for>`.
2. **Фрагменты (Fragments):** Если `v-for` применяется к нескольким элементам (через `<template>`) или если используется `v-if` на корневом уровне, компилятор использует `Fragment` VNode. Это снимает ограничение Vue 2 на "только один корневой элемент". `v-for` всегда генерирует `KEYED_FRAGMENT` или `UNKEYED_FRAGMENT` патч-флаг, чтобы рантайм диффер понимал, как обходить список.
3. **Комментарии-заглушки (Comment VNodes):** Если у `v-if` нет парного `v-else` и условие ложно (false), компилятор генерирует вызов `createCommentVNode('v-if', true)`. В DOM вставляется `<!---->`. Это критически важно, чтобы рантайм имел "якорь" (anchor) в DOM-дереве, куда можно будет вставить настоящий элемент, когда `v-if` станет `true`.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
