---
type: internal
tags:
  - vue/internals
  - vue/internals/performance
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Performance Optimization]]"
---

# Performance Cost Model в Vue.js

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Performance Optimization]].
> Версия исходников · [Vue 3.5.47 · vnode.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)

- **Три слоя стоимости:** reactivity (track/trigger), VDOM (аллокация VNodes + diff), compiler (перенос работы в AOT). Ядро давит все три, но разными средствами.
- **`ShapeFlags`** — битовая маска типа узла и формы детей: вместо `typeof children === 'string'`/`Array.isArray` идут `vnode.shapeFlag & ShapeFlags.ELEMENT`.
- **`PatchFlags`** — маска изменчивости, посчитанная компилятором: `patchElement` обновляет только помеченные пропсы, а не все.
- **Цена GC** учитывается как отдельная метрика: меньше объектов на апдейт — меньше пауз; отсюда статические hoisting'и и отказ от VNodes в Vapor.
- **Vapor** сдвигает модель к нулевым затратам на VDOM: шаблон компилируется в императивные DOM-вызовы, обновления идут точечными эффектами.

## 2. Визуализация (Mermaid)

```mermaid
pie title "Абстрактный Cost Model обновления компонента (VDOM Mode)"
    "Dependency Tracking (Reactivity)" : 15
    "VNode Allocation (Memory)" : 25
    "VDOM Diffing (Patching)" : 40
    "Actual DOM Manipulation" : 20
```

```mermaid
flowchart TD
    State[Изменение стейта] --> Trigger[Trigger Effects]
    Trigger --> Scheduler[Job Queue / Scheduler]
    Scheduler --> Render["render(): Create VNodes"]
    Render --> Patch["patch(): Diff VNodes"]
    Patch --> DOM[Update Real DOM]

    style Patch fill:#f9f,stroke:#333,stroke-width:2px
    style Render fill:#f9f,stroke:#333,stroke-width:2px
    note[Vapor Mode полностью исключает<br>этапы Render и Patch] -.-> Patch
```

## 3. Ссылки на исходный код
- [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (Структура VNode, ShapeFlags)
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (Алгоритм патчинга)
- [`packages/compiler-core/src/transforms/cacheStatic.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/cacheStatic.ts) (Static Hoisting)

## 4. Разбор реализации (Code Deep Dive)

Одним из главных способов снижения стоимости рантайма во Vue является использование **Shape Flags**. Это позволяет движку вместо тяжелых проверок (например, `typeof vnode.children === 'string'`) использовать сверхбыстрые побитовые операции.

```typescript
// packages/shared/src/shapeFlags.ts
export const enum ShapeFlags {
  ELEMENT = 1,
  FUNCTIONAL_COMPONENT = 1 << 1,
  STATEFUL_COMPONENT = 1 << 2,
  TEXT_CHILDREN = 1 << 3,
  ARRAY_CHILDREN = 1 << 4,
  SLOTS_CHILDREN = 1 << 5,
  TELEPORT = 1 << 6,
  SUSPENSE = 1 << 7,
  COMPONENT_SHOULD_KEEP_ALIVE = 1 << 8,
  COMPONENT_KEPT_ALIVE = 1 << 9,
  COMPONENT = ShapeFlags.STATEFUL_COMPONENT | ShapeFlags.FUNCTIONAL_COMPONENT
}

// packages/runtime-core/src/renderer.ts (упрощенно)
const patch = (n1, n2, container, anchor) => {
  if (n1 === n2) return

  const { type, shapeFlag } = n2

  // Быстрая побитовая проверка вместо сложных if-else и typeof
  if (shapeFlag & ShapeFlags.ELEMENT) {
    processElement(n1, n2, container, anchor)
  } else if (shapeFlag & ShapeFlags.COMPONENT) {
    processComponent(n1, n2, container, anchor)
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Static Hoisting (Поднятие статики):** Компилятор выносит статические VNodes за пределы функции `render`. Это экономит аллокацию памяти при каждом перерендере.
- **Block Tree & PatchFlags:** Vue генерирует VNodes с `patchFlag` (также битовая маска), указывающим, что именно изменилось (например, только `TEXT` или только `CLASS`). Это позволяет алгоритму diffing пропускать целые ветви VDOM и обновлять только точечные атрибуты.
- **Vapor Mode:** В случаях, когда стоимость VDOM неприемлема (ограниченные устройства, огромные таблицы), Vapor Mode позволяет компилировать код напрямую в `document.createElement` и `effect`, минуя `VNode` и фазу diffing полностью.

## Связанное

- [[Performance Optimization]]
