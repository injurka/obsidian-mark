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

# Ленивые вычисления и кэширование (Lazy Evaluation & Caching)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`computed(getter)` не запускает геттер в конструкторе:** создаётся `ReactiveEffect(getter, scheduler)`, где `scheduler` только помечает `_dirty = true` и вызывает `triggerRefValue`.
- **Первое чтение `.value`:** `trackRefValue(this)`, затем `effect.run()`; результат кладётся в `_value`, `_dirty = false`.
- **Повторные чтения при `_dirty === false`** возвращают `_value` без вызова геттера.
- **Инвалидация не пересчитывает:** `scheduler` не выполняет геттер, а лишь поднимает флаг и уведомляет подписчиков.
- **Ленивость оставляет «зомби»:** после размонтирования компонента геттер может больше никогда не выполниться — это ожидаемо и экономит CPU.
- **Контракт:** геттер должен быть чистым — ни порядок, ни число его вызовов не гарантированы.

## 2. Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    state "Создание Computed" as Create
    state "Первое чтение .value" as Read1
    state "Повторное чтение .value" as Read2
    state "Изменение зависимости" as DepChange
    state "Чтение после изменения" as Read3
    state "Кэширование результата\n_dirty = false" as Cached
    state "Computed помечен грязным\n_dirty = true\nУведомление подписчиков" as Dirty

    [*] --> Create : effect не запускается
    Create --> Read1
    Read1 --> Cached : Запуск fn()
    Cached --> Read2
    Read2 --> Cached : Возврат кэша
    
    Cached --> DepChange
    DepChange --> Dirty : Вызов trigger()
    
    Dirty --> Read3
    Read3 --> Cached : Пересчет fn()
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/computed.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

В реализации до версии 3.4 это выглядело как класс с флагом `_dirty` и внутренним эффектом, планировщик (`scheduler`) которого просто сбрасывал флаг в `true`, но **не выполнял функцию сразу**.

```typescript
// packages/reactivity/src/computed.ts (Упрощенная старая модель)

class ComputedRefImpl<T> {
  public dep?: Dep = undefined
  private _value!: T
  public readonly effect: ReactiveEffect<T>
  public _dirty = true // Изначально грязный (нужен пересчет)

  constructor(getter: ComputedGetter<T>) {
    // Создаем эффект. Передаем getter и SCHEDULER!
    this.effect = new ReactiveEffect(getter, () => {
      if (!this._dirty) {
        this._dirty = true // Если зависимости изменились, просто помечаем грязным
        triggerRefValue(this) // И пинаем подписчиков этого Computed
      }
    })
  }

  get value() {
    trackRefValue(this) // Кто-то читает меня. Трекаем.
    if (this._dirty) {
      this._dirty = false
      this._value = this.effect.run()! // Пересчитываем ТОЛЬКО если мы грязные
    }
    return this._value // Возвращаем кэш
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Проблема Zombie Effects (Мертвые вычисления):** Ленивость означает, что если компонент демонтирован (unmounted), и зависимость изменилась, Computed *никогда* не будет пересчитан, так как его `.value` больше никто не читает. Это экономит CPU. 
- **Побочные эффекты (Side-effects):** Геттеры Computed **ОБЯЗАНЫ** быть чистыми функциями (Pure Functions). Из-за ленивости и кэширования нет гарантии *когда* (и сколько раз) функция выполнится. Если в ней делать HTTP-запросы или мутировать DOM, логика приложения сломается. Для side-effects существуют Watchers.
