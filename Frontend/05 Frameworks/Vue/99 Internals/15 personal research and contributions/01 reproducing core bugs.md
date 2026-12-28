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

# Воспроизведение багов в ядре (Reproducing Core Bugs)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · computed.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- `ComputedRefImpl` — стейт-машина `_dirty`/`_value`: `get value` зовёт `trackRefValue(this)` и пересчитывает только при `_dirty`.
- Инвалидация идёт через scheduler-коллбек `ReactiveEffect`, а не через прямой вызов геттера: `_dirty = true` + `triggerEffects(this.dep)` — так флаг доходит по цепочке A ← B ← C.
- Классический баг: если `_dirty` ставится только на самом computed и не пробрасывается дальше, ленивый `B` не прочитан и `A` остаётся с устаревшим кэшем.
- `this.effect.computed = this` — обратная ссылка, нужна для `isComputed` и деоптимизации вложенных computed.
- `ReactiveEffect.stop()` + флаг `active` отвязывают computed от графа при unmount, иначе утечка.
- 3.5+ добавляет versioning/двусвязные списки, чтобы `A` при двух изменённых зависимостях за тик считался один раз (glitch prevention).

## 2. Визуализация (Mermaid)
```mermaid
sequenceDiagram
    participant State as C (Reactive)
    participant CompB as B (Computed)
    participant CompA as A (Computed)
    participant Render as Effect (Render)

    Render->>CompA: get value()
    CompA->>CompB: get value()
    CompB->>State: get prop
    Note over State, Render: Initial Render & Dependency Tracking Complete

    State->>State: Mutation (set)
    State->>CompB: trigger()
    CompB-->>CompA: trigger() (Marks dirty)
    CompA-->>Render: scheduler() (Queues render)

    Render->>CompA: get value()
    Note over CompA: A is dirty, re-evaluates
    CompA->>CompB: get value()
    Note over CompB: B is dirty, re-evaluates
    CompB->>State: get prop
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts) (`ComputedRefImpl`)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) (`triggerEffects`, `trackEffects`)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Как устроена стейт-машина в `ComputedRefImpl` для решения этой проблемы:

```typescript
export class ComputedRefImpl<T> {
  public dep?: Dep = undefined
  private _value!: T
  public readonly effect: ReactiveEffect<T>
  public _dirty = true

  constructor(getter: ComputedGetter<T>, setter: ComputedSetter<T>) {
    this.effect = new ReactiveEffect(
      getter,
      // SCHEDULER: Вызывается, когда зависимости меняются
      () => {
        if (!this._dirty) {
          this._dirty = true // Инвалидируем кэш
          // Каскадный триггер: сообщаем тем, кто зависит от НАС, что мы изменились
          if (this.dep) {
            triggerEffects(this.dep)
          }
        }
      }
    )
    this.effect.computed = this
  }

  get value() {
    // Собираем зависимости (если мы внутри другого эффекта)
    trackRefValue(this)
    if (this._dirty) {
      this._value = this.effect.run()!
      this._dirty = false
    }
    return this._value
  }
}
```
**Комментарий**: Ключевая часть фикса старых багов — наличие функции `scheduler` (второй аргумент `ReactiveEffect`). Когда реактивная зависимость (например, `C`) мутирует, она не вызывает `getter` напрямую, она вызывает `scheduler`. Он ставит `_dirty = true` и **сразу же** делает `triggerEffects(this.dep)`, проталкивая инвалидацию дальше по графу к `A`.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Топологическая сортировка (Topological Sort)**: В Vue 3.5+ введен механизм контроля версий (versioning) или двусвязные списки (doubly-linked lists) в `Subscriber` паттерне, чтобы избежать повторных вычислений (Glitch prevention). Если `B` и `C` изменяются в одном тике, а `A` зависит от обоих, `A` должен вычислиться только один раз.
- **Memory Leaks**: `effect` жестко привязан к `computed`. Если компонент размонтируется, `computed` должен перестать отслеживать зависимости. `ReactiveEffect` имеет флаг `active: boolean` и функцию `stop()`, которая отвязывает его от `dep` (вырезая себя из графа).
