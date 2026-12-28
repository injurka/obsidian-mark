---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Block Tree & Dynamic Children

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · vnode.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts). Листинги упрощены для разбора.


## Концепция и Архитектура (Mental Model)

- **Block — это VNode с `dynamicChildren`.** Компилятор оборачивает корень шаблона и каждую структурную границу (`v-for`, `v-if`, слоты) в `openBlock()` / `createBlock()`.
- **Глобальные `currentBlock` + `blockStack`** (`vnode.ts`): `openBlock(disableTracking)` кладёт новый массив в стек и делает его текущим, `closeBlock()` снимает верхний.
- **Саморегистрация динамиков:** в конце `createBaseVNode` узел делает `currentBlock.push(vnode)`, если `isBlockTreeEnabled > 0`, есть `currentBlock`, узел не сам блок (`!isBlockNode`) и при этом `vnode.patchFlag > 0 || shapeFlag & ShapeFlags.COMPONENT` (компоненты регистрируются всегда — иначе потеряется `instance` для последующего unmount).
- **`createBlock` → `setupBlock` забирает `currentBlock` в `vnode.dynamicChildren`**, закрывает блок и пушит сам VNode в родительский `currentBlock`; пустой блок получает `EMPTY_ARR`, а не новый массив.
- **`patchBlockChildren` идёт по индексам** (`oldChildren[i]` vs `newChildren[i]`) и вызывает `patch` напрямую, минуя статичных родителей. Отсюда инвариант: длина и порядок `dynamicChildren` у блока и его предыдущей версии обязаны совпадать, иначе ставится `PatchFlags.BAIL` (-2) и включается полный рекурсивный обход.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    subgraph "Template"
        T[div] --> T1[h1 'Static']
        T --> T2[p]
        T2 --> T3[span 'User: ' + msg]
        T --> T4[i 'Icon']
    end

    subgraph "Block Tree (Runtime)"
        B[Block: div <br/>dynamicChildren: Array]
        B -.->|Рекурсивный diff пропущен| S1[h1 - Static]
        B -.->|Рекурсивный diff пропущен| S2[p - Static Shell]
        B -.->|Рекурсивный diff пропущен| S3[i - Static]

        B -->|"O(1) Flat diff"| D[span - Dynamic]
    end
```

## Ссылки на исходный код (Source Code References)
- **Управление блоками:** [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (функции `openBlock`, `setupBlock`, `createBlock`)
- **Патчинг блоков:** [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (функция `patchBlockChildren`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Компилятор генерирует код с использованием `openBlock()` и `createElementBlock()`. В рантайме работает стек текущих блоков (Global Block Stack).

```typescript
// packages/runtime-core/src/vnode.ts

// Глобальные переменные для отслеживания текущего открытого блока
export let currentBlock: VNode[] | null = null

export function openBlock(disableTracking = false) {
  // Открываем новый блок. Кладем его в стек.
  blockStack.push((currentBlock = disableTracking ? null : []))
}

export function createBlock(
  type: VNodeTypes,
  props?: Record<string, any> | null,
  children?: any,
  patchFlag?: number,
  dynamicProps?: string[]
): VNode {
  // Создаем обычный VNode
  const vnode = createBaseVNode(type, props, children, patchFlag, dynamicProps, true)

  // Присваиваем собранные динамические узлы этому блоку
  // currentBlock был заполнен дочерними динамическими VNode (через createVNode)
  vnode.dynamicChildren = currentBlock || (EMPTY_ARR as any)

  // Закрываем блок и возвращаем его
  closeBlock()

  // Вставляем этот блок как динамический ребенок в родительский блок (если он есть)
  if (currentBlock) {
    currentBlock.push(vnode)
  }

  return vnode
}
```

Как VNode попадает в `currentBlock`? Внутри базовой функции `createVNode` есть проверка: если у узла есть `patchFlag` (он динамический) и открыт `currentBlock`, то узел добавляет сам себя в `currentBlock`.

```typescript
// Внутри createBaseVNode (упрощенно):
if (isBlockTreeEnabled && vnode.patchFlag > 0 && currentBlock) {
  currentBlock.push(vnode) // Я динамический, запомни меня!
}
```

А в рендерере (`renderer.ts`) функция `patchBlockChildren` просто обходит плоский массив:

```typescript
const patchBlockChildren = (oldChildren, newChildren, fallbackContainer, ...) => {
  for (let i = 0; i < newChildren.length; i++) {
    const oldVNode = oldChildren[i]
    const newVNode = newChildren[i]
    // Прямой патчинг динамического узла, минуя его статичных родителей!
    patch(oldVNode, newVNode, fallbackContainer, ...)
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **v-if и v-for ломают структуру:** Если динамический ребенок находится внутри `v-if`, компилятор не может предсказать, будет ли он существовать. Поэтому `v-if` и `v-for` заставляют компилятор создавать **Вложенные Блоки (Nested Blocks)**. Вложенный блок выступает как динамический ребенок для родительского блока, а внутри себя имеет свой `dynamicChildren`.
- **Bail Out (Отказ от Block Tree):** Если мы используем Render Functions напрямую (вручную пишем `h()`) или вставляем динамические слоты, `runtime-core` не может гарантировать безопасность плоского патчинга (так как нет AOT анализа). В таких случаях флаг `patchFlag` может получить значение `BAIL` (-2), и `patch` перейдет в медленный "Legacy Mode" (рекурсивный обход всего дерева, как в Vue 2).
