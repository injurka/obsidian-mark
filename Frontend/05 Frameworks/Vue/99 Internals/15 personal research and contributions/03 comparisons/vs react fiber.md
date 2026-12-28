---
type: internal
tags:
  - vue/internals
  - vue/internals/research
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Vue Virtual DOM vs React Fiber

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · vnode.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Vue: `openBlock`/`createBlock` собирают `dynamicChildren` — плоский массив только динамических узлов; `patchBlockChildren` идёт синхронным `for` с `patch` внутри, сложность O(D).
- React: аналог VNode — Fiber (`child`/`sibling`/`return`), `performUnitOfWork` + `shouldYieldToRenderer` дают прерываемость ценой обхода всего дерева.
- Причина разницы: шаблоны Vue статически анализируются компилятором (`PatchFlags`), JSX по умолчанию такой информации не даёт, поэтому React сравнивает `oldProps`/`newProps` целиком.
- PatchFlags: рантайм делает `if (patchFlag & 1) updateText()` вместо диффа всех пропсов узла.
- Trade-off: синхронный `patch` блокирует поток на больших полностью динамических списках; во Vue это решается виртуализацией, а не Fiber.

## 2. Визуализация (Mermaid)
```mermaid
graph TD
    subgraph Vue["Vue: Block Tree (Fast Path)"]
        V_Root(Block Root) -->|Tracks ONLY dynamic| V_Dyn1(Dynamic VNode)
        V_Root -->|Tracks ONLY dynamic| V_Dyn2(Dynamic VNode)
        V_Root -.-> V_Static(Static VNode - Skipped entirely)
    end

    subgraph React["React Fiber (Linked List)"]
        R_Root(Fiber Node) -->|child| R_Child(Fiber Node)
        R_Child -->|sibling| R_Sib(Fiber Node)
        R_Sib -->|return| R_Root
        R_Root -.->|Time yield to Main Thread| Browser(Browser Event Loop)
    end
```

## 3. Ссылки на исходный код (Source Code References)
- Vue: [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (Block Trees: `openBlock`, `createBlock`)
- Vue: [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (Синхронный `patch`)
- React (для сравнения): `react-reconciler/src/ReactFiberWorkLoop.js`
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Во Vue `patch` (reconciliation) линеен для динамических узлов:

```typescript
// Vue Runtime (упрощенно)
function patchBlockChildren(
  oldChildren: VNode[],
  newChildren: VNode[],
  fallbackContainer: Element
) {
  // Vue обходит ТОЛЬКО те узлы, которые реально могут измениться!
  for (let i = 0; i < newChildren.length; i++) {
    const oldVNode = oldChildren[i]
    const newVNode = newChildren[i]
    // Синхронный, но невероятно быстрый patch, так как O(D) где D - динамические узлы
    patch(
      oldVNode,
      newVNode,
      newVNode.hostElement || fallbackContainer,
      null // anchor
    )
  }
}
```
**Комментарий**: В отличие от React, где `performUnitOfWork` возвращает следующий Fiber и проверяет `shouldYieldToRenderer()`, Vue вызывает `patch` синхронно в цикле `for`. У Vue нет Fiber-ов. VNode — это простой объект.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **PatchFlags**: Vue компилятор помечает каждый динамический узел битовым флагом (например, `TEXT = 1`, `CLASS = 2`). Рантайму не нужно сравнивать все пропсы, он смотрит `if (patchFlag & 1) updateText()`. React сравнивает `oldProps` и `newProps` поверхностно целиком.
- **Trade-off**: Vue проигрывает React в сценариях с огромными списками, которые *все* динамические (нет статики) и рендерятся одновременно, так как синхронный цикл заблокирует UI. Но для этого во Vue есть виртуализация (Virtual Scroller), а в React Fiber пытается (не всегда удачно) сгладить этот спайк.
