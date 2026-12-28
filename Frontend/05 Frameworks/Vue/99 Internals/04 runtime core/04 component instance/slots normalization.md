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

# Slots Normalization

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · componentSlots.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentSlots.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **Слот — всегда функция `(props?) => VNode[]`.** `initSlots` создаёт `instance.slots = createInternalObject()` и различает три входа: `SLOTS_CHILDREN` с `children._` (объект компилятора копируется через `assignSlots`), объект без флага → `normalizeObjectSlots`, обычные дети → `normalizeVNodeSlots` (всё в `default`).
- **`SlotFlags` в скрытом поле `_`:** `STABLE = 1`, `DYNAMIC = 2`, `FORWARDED = 3`; `STABLE` позволяет дочернему компоненту не перерендериваться при ререндере родителя.
- **`FORWARDED`** — ссылка на чужую функцию-слот передаётся дальше без обёртки, чтобы не терять владельца зависимости.
- **`_` (SlotFlags) переносится на объект слотов non-enumerable** через `def(slots, '_', type, true)`; `updateSlots` читает этот маркер, чтобы решить, можно ли пропустить перерендер ребёнка.
- **Ленивость — часть контракта:** `v-if="false"` внутри ребёнка просто не вызывает `slotFn()`, VNode для слота не создаются.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Родительский VNode <br/> vnode.children] --> B{Тип children?}

    B -->|Object| C["Компилированные слоты (Compiled)"]
    C --> D[Нормализация в instance.slots]

    B -->|Array/String| E["Raw контент (Например, h('div', 'text'))"]
    E --> F["Оборачивание в функцию <br/> instance.slots.default = () => children"]

    B -->|Function| G["Single Function (default slot)"]
    G --> H[instance.slots.default = fn]

    D --> I[Component Render Phase]
    F --> I
    H --> I

    I -->|"Вызов slots.default()"| J[Создание VNodes контента]
```

## Ссылки на исходный код (Source Code References)
- **Нормализация слотов:** [`packages/runtime-core/src/componentSlots.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentSlots.ts) (функции `initSlots`, `normalizeObjectSlots`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Процесс нормализации происходит в начале фазы монтирования компонента.

```typescript
// packages/runtime-core/src/componentSlots.ts

export function initSlots(
  instance: ComponentInternalInstance,
  children: VNodeNormalizedChildren
) {
  if (instance.vnode.shapeFlag & ShapeFlags.SLOTS_CHILDREN) {
    // Если флаг говорит, что дети - это слоты (скомпилировано из шаблона)
    const type = (children as RawSlots)._
    if (type) {
      // Это скомпилированный объект слотов от Compiler DOM
      // Мы можем просто присвоить его instance.slots
      instance.slots = cloneIfMounted(children as Slots)
      // Оптимизация: помечаем, что слоты стабильны и не требуют глубокого diffing
      def(instance.slots, '_', type)
    } else {
      normalizeObjectSlots(children as RawSlots, (instance.slots = {}), instance)
    }
  } else {
    // Fallback: ручное использование render-функции (h)
    // Разработчик написал `h(Component, 'text')` или `h(Component, [h('div')])`
    instance.slots = {}
    if (children) {
      // Весь этот raw-контент складывается в дефолтный слот!
      normalizeVNodeSlots(instance, children)
    }
  }

  // Защита для Public API, чтобы слоты всегда возвращали Proxy
  def(instance.slots, InternalObjectKey, 1)
}

function normalizeVNodeSlots(
  instance: ComponentInternalInstance,
  children: VNodeNormalizedChildren
) {
  // Оборачиваем статические VNode в ленивую функцию
  const normalized = normalizeVNode(children)
  // instance.slots.default теперь возвращает массив VNodes
  instance.slots.default = () => [normalized]
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Slot Flags (`_` property):** Скомпилированный объект слотов всегда содержит скрытое свойство `_`. Это перечисление (`SlotFlags`), которое говорит рендереру о типе слотов: `STABLE` (1), `DYNAMIC` (2) или `FORWARDED` (3). Если слоты `STABLE` (что бывает в 90% случаев), ядро Vue знает, что при перерендере родителя слоты ребенка не изменились, и ребенку *не нужно* перерендериваться (Bail Out).
- **Разрыв реактивности (Reactivity Disconnect):** Слоты всегда вычисляются (invoke) в контексте Родителя, так как именно родитель скомпилировал эту функцию-слот. Однако *вызов* этой функции происходит внутри метода `render()` Ребенка. Это означает, что если внутри слота есть реактивная переменная родителя (`state.msg`), то при изменении этой переменной Vue заставит перерендериться *только родителя* (ведь он владелец зависимости), а родитель затем вызовет обновление ребенка и передаст ему новые слоты.
- **VNode Proxying (Forwarding):** Когда вы пробрасываете слот дальше (`<template #default><slot /></template>`), Vue использует флаг `FORWARDED`. Это сигнал рендереру не создавать лишние слои абстракций, а просто передать ссылку на оригинальную функцию-слот из инстанса деда напрямую внуку.
