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

# Shape Flags & Bitwise Ops

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · shapeFlags.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/shapeFlags.ts). Листинги упрощены для разбора.


## Концепция и Архитектура (Mental Model)

- **`enum ShapeFlags` в [`packages/shared/src/shapeFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/shapeFlags.ts):** `ELEMENT = 1`, `FUNCTIONAL_COMPONENT = 1 << 1`, `STATEFUL_COMPONENT = 1 << 2`, `TEXT_CHILDREN = 1 << 3`, `ARRAY_CHILDREN = 1 << 4`, `SLOTS_CHILDREN = 1 << 5`, `TELEPORT = 1 << 6`, `SUSPENSE = 1 << 7`, `COMPONENT_SHOULD_KEEP_ALIVE = 1 << 8`, `COMPONENT_KEPT_ALIVE = 1 << 9`.
- **`COMPONENT` — не бит, а маска** `STATEFUL_COMPONENT | FUNCTIONAL_COMPONENT` (= 6): одна проверка `shapeFlag & 6` покрывает оба вида компонентов.
- **Флаг собирается при создании VNode** побитовым `|=`: тип узла (`isString` → `ELEMENT`, объект → `STATEFUL_COMPONENT`, функция → `FUNCTIONAL_COMPONENT`) плюс тип детей (`TEXT_CHILDREN` / `ARRAY_CHILDREN` / `SLOTS_CHILDREN`).
- **Инвариант: один `number` кодирует две независимые оси** — вид узла (младшие биты) и вид детей (старшие), поэтому проверки не пересекаются и не требуют ветвления.
- **Проверка не требует ветвления по строкам:** `shapeFlag & 1`, `& 6`, `& 64` — одна ALU-операция и переход, тогда как `typeof`/`Array.isArray`/`instanceof` пришлось бы вызывать на каждом узле в `patch`.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["VNode shapeFlag = 9 (1001)"] --> T{"Проверка битов типа"}
    T -->|"1 ELEMENT"| T1["элемент: да"]
    T -->|"2 FUNCTIONAL"| T2["functional: нет"]
    T -->|"4 STATEFUL"| T3["stateful: нет"]
    A --> CH{"Проверка битов детей"}
    CH -->|"8 TEXT_CHILDREN"| K1["текст. дети: да"]
    CH -->|"16 ARRAY_CHILDREN"| K2["массив: нет"]
    T1 --> P["processElement"]
    K1 --> Q["hostSetElementText"]
    P --> Q
```

## Ссылки на исходный код (Source Code References)
- **Определение флагов:** [`packages/shared/src/shapeFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/shapeFlags.ts)
- **Использование в рендерере:** [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (функции `patch`, `mountElement`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В файле `shapeFlags.ts` (в пакете `shared`) определен `const enum` со всеми возможными состояниями.

```typescript
// packages/shared/src/shapeFlags.ts

export const enum ShapeFlags {
  ELEMENT = 1,                     // 000000001
  FUNCTIONAL_COMPONENT = 1 << 1,   // 000000010 (2)
  STATEFUL_COMPONENT = 1 << 2,     // 000000100 (4)
  TEXT_CHILDREN = 1 << 3,          // 000001000 (8)
  ARRAY_CHILDREN = 1 << 4,         // 000010000 (16)
  SLOTS_CHILDREN = 1 << 5,         // 000100000 (32)
  TELEPORT = 1 << 6,               // 001000000 (64)
  SUSPENSE = 1 << 7,               // 010000000 (128)
  COMPONENT_SHOULD_KEEP_ALIVE = 1 << 8,
  COMPONENT_KEPT_ALIVE = 1 << 9,
  COMPONENT = ShapeFlags.STATEFUL_COMPONENT | ShapeFlags.FUNCTIONAL_COMPONENT
}
```

При создании VNode, флаг вычисляется заранее (состояние узла + состояние детей):
```typescript
// Упрощенный пример из createVNode
let shapeFlag = isString(type)
  ? ShapeFlags.ELEMENT
  : isObject(type)
    ? ShapeFlags.STATEFUL_COMPONENT
    : isFunction(type)
      ? ShapeFlags.FUNCTIONAL_COMPONENT
      : 0;

// Если у элемента текстовые дети, добавляем флаг (побитовое ИЛИ)
if (isString(children)) {
  shapeFlag |= ShapeFlags.TEXT_CHILDREN // Например, 1 | 8 = 9
}
```

Внутри `patch` проверки выполняются молниеносно:
```typescript
// packages/runtime-core/src/renderer.ts

const patch = (n1, n2, container, ...) => {
  const { type, shapeFlag } = n2

  // Побитовое И. Проверяем, является ли узел компонентом (Stateful или Functional)
  if (shapeFlag & ShapeFlags.COMPONENT) {
    processComponent(n1, n2, container, ...)
  } else if (shapeFlag & ShapeFlags.ELEMENT) {
    processElement(n1, n2, container, ...)
  } else if (shapeFlag & ShapeFlags.TELEPORT) {
    (type as typeof TeleportImpl).process(...)
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Inline Enums:** Обратите внимание, что `ShapeFlags` — это `const enum`. TypeScript при компиляции полностью удаляет этот enum и инлайнит числа прямо в код. `if (shapeFlag & ShapeFlags.ELEMENT)` превращается в бандле в `if (shapeFlag & 1)`. Никакого оверхеда на чтение свойств объекта!
- **Скорость JIT-компиляции:** Битовые операции (`&`, `|`, `^`) работают на уровне регистров процессора. JIT-компиляторы (V8) обожают такие инструкции и выполняют их за 1 такт процессора.
- **Двойные проверки:** `ShapeFlags.COMPONENT` сам по себе является результатом `1 << 1 | 1 << 2` (т.е. 6). Это позволяет одним вызовом `shapeFlag & 6` проверить, является ли узел *любым* компонентом, вместо того, чтобы делать `if (isFunctional || isStateful)`.
