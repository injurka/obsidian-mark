---
type: internal
tags:
  - vue/internals
  - vue/internals/reactivity
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Custom Ref (Пользовательские рефы)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`CustomRefImpl`** хранит только `dep` и две функции `_get`/`_set`, полученные из фабрики.
- **Фабрика вызывается в конструкторе** с `() => trackRefValue(this)` и `() => triggerRefValue(this)`; геттер и сеттер `.value` сами `track`/`trigger` не вызывают.
- **`__v_isRef = true`** — чтобы `isRef`, `unref` и `proxyRefs` работали с кастомным рефом как с обычным.
- **Инвариант:** `get` обязан быть чистым (только `track`), иначе `trigger` из геттера даёт бесконечный цикл.
- **Нет `onScopeDispose`-хука:** таймеры и подписки, созданные фабрикой, надо снимать вручную или через `effectScope`.

## 2. Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant UI as Component Render
    participant CR as CustomRefImpl
    participant Factory as Factory()
    participant T as Timer (setTimeout)

    UI->>CR: reads `.value`
    CR->>Factory: get()
    Factory->>CR: track()
    CR-->>UI: returns cached value
    
    UI->>CR: sets `.value = 'A'`
    CR->>Factory: set('A')
    Factory->>T: starts timer (300ms)
    
    T-->>Factory: timer resolves
    Factory->>CR: trigger()
    CR-->>UI: Forces re-render
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/ref.ts` (Класс `CustomRefImpl`)
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Реализация `customRef` предельно лаконична. Это класс, который принимает фабрику и вызывает её в конструкторе, передавая функции-обёртки.

```typescript
// packages/reactivity/src/ref.ts

class CustomRefImpl<T> {
  public dep?: Dep = undefined
  public readonly __v_isRef = true

  private readonly _get: ReturnType<CustomRefFactory<T>>['get']
  private readonly _set: ReturnType<CustomRefFactory<T>>['set']

  constructor(factory: CustomRefFactory<T>) {
    // Вызываем фабрику, инжектируя track и trigger
    const { get, set } = factory(
      () => trackRefValue(this),
      () => triggerRefValue(this)
    )
    this._get = get
    this._set = set
  }

  get value() {
    // В отличие от обычного RefImpl, мы НЕ вызываем track() здесь!
    // Мы ожидаем, что пользователь вызовет track() внутри _get().
    return this._get()
  }

  set value(newVal) {
    // И trigger() мы здесь тоже НЕ вызываем.
    this._set(newVal)
  }
}

export function customRef<T>(factory: CustomRefFactory<T>): Ref<T> {
  return new CustomRefImpl(factory) as any
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Интеграция с внешними стейт-менеджерами:** `customRef` — идеальный инструмент для связывания Vue с RxJS Observables, Redux сторами или XState машинами. Вы подписываетесь на внешний стор внутри сеттера/конструктора, и вызываете `trigger()`, когда стор пушит новое значение.
- **Риск бесконечного цикла:** Если в кастомном `get()` вызвать `trigger()`, произойдёт бесконечный цикл. `get()` должен быть идемпотентным (pure) и содержать только `track()`.
- **Захват памяти:** Если фабрика создает таймеры или подписки, `customRef` не имеет встроенного хука `onScopeDispose` (как у `watch`). Придется вручную управлять отписками, если реф уничтожается (или использовать `effectScope`).
