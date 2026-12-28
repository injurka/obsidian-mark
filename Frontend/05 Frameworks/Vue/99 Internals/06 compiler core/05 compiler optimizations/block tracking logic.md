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

# Block Tracking & Block Tree (Блоки)

> Версия исходников · [Vue 3.5.47 · vnode.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Глобальный стек:** `blockStack: (VNode[] | null)[]` и `currentBlock` в `runtime-core/vnode.ts`; `openBlock()` пушит новый массив, `closeBlock()` восстанавливает предыдущий.
- **Регистрация.** В `createBaseVNode` учитываются активность трекинга, текущий блок и тип узла. В список могут попасть компоненты и узлы с положительным флагом. Отдельно исключается случай, когда нужен только `NEED_HYDRATION`.
- **`createBlock`** создаёт VNode, присваивает `vnode.dynamicChildren = currentBlock` и закрывает блок; корень компонента, ветка `v-if` и итерация `v-for` — самостоятельные блоки.
- **Comma-operator `(openBlock(), createElementBlock(...))`:** `openBlock` вычисляется до аргументов, поэтому вложенные `createVNode` успевают зарегистрироваться в нужном массиве.
- **Рантайм:** `patchBlockChildren` идёт по `dynamicChildren` и не заходит в статические поддеревья — сложность O(динамических узлов), а не O(всех).
- **Bailout:** при нестабильной структуре (`v-if`/`v-for` внутри) компилятор открывает вложенный блок, а `patchFlag: BAIL` отключает оптимизированный обход.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    subgraph Virtual DOM Tree Structure
    Root["Block Root VNode"] --> Static1[Static Div]
    Static1 --> Dyn1["Span (PatchFlag: TEXT)"]
    Root --> Static2[Static Section]
    Static2 --> Static3[Static Div]
    Static3 --> Dyn2["P (PatchFlag: CLASS)"]
    end

    subgraph Block dynamicChildren Array ["Block dynamicChildren Array (Flattened)"]
    Root -.->|Stores Array| Array["[ Dyn1, Dyn2 ]"]
    end

    subgraph Runtime Update Phase
    Update[Component Renders] --> Diff[Diffing Engine]
    Diff -->|Fast Path Iteration| Array
    Diff -.->|Ignores| Static1
    Diff -.->|Ignores| Static2
    Diff -.->|Ignores| Static3
    end
```

## Ссылки на исходный код

- **Рантайм-трекинг:** [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (функции `openBlock`, `createBlock`, `setupBlock`)
- **Компилятор генерация:** [`packages/compiler-core/src/codegen.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts) (Инжектирование `openBlock()`)

## Разбор реализации (Code Deep Dive)

Блоки трекаются глобально в рантайме через стек (массив массивов).

```typescript
// Упрощенная выдержка из runtime-core/src/vnode.ts
export const blockStack: (VNode[] | null)[] = []
export let currentBlock: VNode[] | null = null

// Вызывается перед созданием корня компонента или v-if/v-for ветки
export function openBlock() {
  blockStack.push((currentBlock = []))
}

export function closeBlock() {
  blockStack.pop()
  currentBlock = blockStack[blockStack.length - 1] || null
}

// Схема отбора в createBaseVNode. Корень блока обрабатывает setupBlock.
if (
  isBlockTreeEnabled > 0 && !isBlockNode && currentBlock &&
  (vnode.patchFlag > 0 || (vnode.shapeFlag & ShapeFlags.COMPONENT)) &&
  vnode.patchFlag !== PatchFlags.NEED_HYDRATION
) {
  currentBlock.push(vnode)
}

// Создание самого Block узла (оборачивает обычный VNode)
export function createBlock(type, props, children, patchFlag, dynamicProps) {
  const vnode = createVNode(type, props, children, patchFlag, dynamicProps)
  // Сохраняем собранный плоский массив в свойство vnode
  vnode.dynamicChildren = currentBlock
  closeBlock()
  return vnode
}
```

Сгенерированный компилятором код выглядит так:
```javascript
// openBlock(true) инициализирует сборку
// createElementBlock завершает и возвращает Блок с dynamicChildren
return (openBlock(), createElementBlock("div", null, [
  createElementVNode("div", null, [
    // Этот узел попадет в dynamicChildren корня!
    createElementVNode("span", null, _toDisplayString(msg), 1 /* TEXT */)
  ])
]))
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Зачем нужна конструкция `(openBlock(), createBlock(...))`?** Это трюк (Comma Operator). `openBlock()` вызывается *до* вычисления аргументов `createBlock` (включая вложенные `createVNode`). Таким образом, стек блоков открывается, все дети рендерятся (и пушат себя в стек), а затем родитель закрывает блок.
2. **Проблема нестабильной структуры (`v-if` / `v-for`):** Блочный обход (`dynamicChildren`) работает только тогда, когда структурная форма дерева гарантированно не меняется. Если внутри дерева есть `v-if`, он может скрыть или показать часть узлов. Это ломает индексное сопоставление плоского массива. **Решение:** компилятор делает *любой* узел с `v-if` или `v-for` **Новым Блоком (New Block)**. Дерево блоков выстраивается иерархически (Блок внутри Блока). Алгоритм `patch` использует блочный диффинг для блоков и рекурсивно проваливается во вложенные структурные Блоки.
3. **Отключение Блоков (Bailout):** Если компонент использует рендер-функции вручную (без шаблона/JSX), он не генерирует `openBlock`. В таком случае VDOM откатывается к медленному (стандартному) рекурсивному `patch`. Это одна из причин, почему шаблоны в Vue 3 работают быстрее "чистого" JSX.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
