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

# Memory Management & GC Profiling во Vue

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Performance Optimization]].
> Версия исходников · [Vue 3.5.47 · reactive.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)

- **`targetMap: WeakMap<target, Map<key, Dep>>`** — метаданные реактивности не удерживают целевые объекты живыми, поэтому отработанный target собирается GC.
- **Vue 3.5:** подписчики хранятся двусвязными списками (`Dep.subs`/`subsHead`/`prev`), а не `Set`/массивами — меньше аллокаций, O(1) вставка/удаление, стабильнее для GC.
- **Владение эффектами:** `EffectScope` рвёт подписки одним `stop()`; unmount компонента останавливает его scope, поэтому «висящих» `Dep` не остаётся.
- **Профилирование:** Heap snapshot до/после mount↔unmount, поиск detached DOM и растущих цепочек `Dep`; внешние подписки закрываются через `onScopeDispose`.

## 2. Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    state "Target Object" as Target
    state "WeakMap (targetMap)" as TargetMap
    state "Map (depsMap)" as DepsMap
    state "Dep (Set / LinkedList)" as Dep
    state "ReactiveEffect" as Effect

    Target --> TargetMap : Ключ
    TargetMap --> DepsMap : Значение
    DepsMap --> Dep : Ключ - свойство объекта
    Dep --> Effect : Содержит подписчиков

    note right of TargetMap
        Если Target больше нигде не используется,
        WeakMap автоматически удалит запись,
        позволяя GC освободить память.
    end note
```

## 3. Ссылки на исходный код
- [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts) (targetMap)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) (ReactiveEffect)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) (Link structures in 3.5+)

## 4. Разбор реализации (Code Deep Dive)

В основе управления памятью реактивности лежит глобальный `targetMap`. Это `WeakMap`, ключами в котором выступают сами целевые объекты (target).

```typescript
// packages/reactivity/src/reactive.ts
// Ключ - исходный объект, Значение - Map свойств
type KeyToDepMap = Map<any, Dep>
const targetMap = new WeakMap<object, KeyToDepMap>()

// Если объект перестанет существовать в пользовательском коде,
// WeakMap не удержит его от сборки мусора.

export function track(target: object, type: TrackOpTypes, key: unknown) {
  if (activeEffect) {
    let depsMap = targetMap.get(target)
    if (!depsMap) {
      targetMap.set(target, (depsMap = new Map()))
    }
    let dep = depsMap.get(key)
    if (!dep) {
      depsMap.set(key, (dep = createDep()))
    }
    trackEffect(activeEffect, dep)
  }
}
```

В Vue 3.5 произошел масштабный рефакторинг реактивности (версия 2). Внедрены двусвязные списки (Doubly-linked lists) вместо массивов/множеств (Sets) для подписок.

```typescript
// packages/reactivity/src/dep.ts (Упрощенно Vue 3.5+)
export class ReactiveEffect<T = any> {
  // Указатели для двусвязного списка подписок
  deps: Link | undefined = undefined
  depsTail: Link | undefined = undefined

  stop() {
    // Очистка графа без дорогих операций Array.splice или Set.delete
    cleanupEffect(this)
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Почему `WeakMap`?** Использование `Map` привело бы к утечке каждого реактивного объекта в приложении. `WeakMap` держит "слабую" ссылку, отдавая приоритет GC.
- **Оптимизация Vue 3.5 (Двусвязные списки):** Исторически Vue использовал массивы и `Set` для хранения зависимостей. При удалении эффекта (например, при уничтожении компонента `v-if`) требовалось удалять его из всех подписок (`Set.delete` или `Array.slice`). Для глубоких деревьев компонентов это создавало микро-паузы из-за ре-аллокации памяти. Переход на двусвязные списки (`Link` узлы) сделал операции добавления/удаления зависимости $O(1)$, кардинально снизив "мусор" (thrashing) для сборщика памяти (GC) в крупных приложениях.

## Связанное

- [[Performance Optimization]]
