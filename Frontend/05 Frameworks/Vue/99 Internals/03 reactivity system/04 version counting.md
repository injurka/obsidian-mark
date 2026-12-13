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

# Версионирование (Version Counting)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`globalVersion`** (`dep.ts`) — глобальный счётчик; `Dep.trigger()` делает `this.version = ++globalVersion`.
- **`Link.version`** фиксирует версию dep на момент подписки, сравнение `link.version !== dep.version` стоит одну проверку числа.
- **`ComputedRefImpl`** хранит `_version` последнего успешного вычисления и сравнивает её с `globalVersion` до обхода зависимостей.
- **Если ни одна зависимость не увеличила версию** — возврат кэша без запуска геттера (O(1) bailout).
- **Diamonds:** после обхода `A` и `B` `C` пересчитывается один раз — повторный `trigger` в том же тике версию не двигает.
- **Версия растёт только при реальном изменении:** `hasChanged` в `set` и `triggerRefValue` отсекает запись того же значения.

## 2. Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    state "Global Version: 10" as GV
    
    state "Computed Property" as CP {
        state "Check cached value" as check
        state "Re-evaluate" as reval
        
        check --> check : Dep Version <= My Version (Cache hit!)
        check --> reval : Dep Version > My Version (Cache miss)
    }
    
    state "Dep: user.age" as Dep {
        state "Set age=30" as set
        set --> "version = ++globalVersion (11)"
    }
    
    Dep --> GV
    CP --> Dep : Reads
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/dep.ts` (`globalVersion`)
- `packages/reactivity/src/computed.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

В файле `dep.ts` определена глобальная переменная:

```typescript
// packages/reactivity/src/dep.ts
export let globalVersion = 0

export class Dep {
  version = 0 // Локальная версия свойства

  trigger() {
    // При изменении свойства - апаем глобальную версию и присваиваем себе
    this.version = ++globalVersion
    // Дальше идет оповещение (dirty levels)
  }
}
```

Внутри `ComputedRefImpl`:

```typescript
// packages/reactivity/src/computed.ts
class ComputedRefImpl {
  public _value: any
  public _version = 0 // Версия последнего успешного вычисления

  get value() {
    // Если мы знаем, что глобально что-то менялось...
    // мы опрашиваем наши зависимости, поменялась ли ИХ версия?
    if (this._isDirty || hasDependenciesChanged(this)) {
      this._value = this.effect.run()!
      // Запоминаем текущую версию после вычисления
      this._version = globalVersion 
      this._isDirty = false
    }
    return this._value
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Решение проблемы "Diamond Problem" для Computed:** Если `C` зависит от `A` и `B`. А `A` и `B` зависят от `Source`. При изменении `Source`, `A` и `B` триггерят `C`. В старых системах `C` мог вычислиться дважды. С помощью системы версий и Dirty Levels (см. далее), `C` посмотрит на версии `A` и `B` и поймет, что нужно перевычислиться лишь один раз.
- **Неявное переиспользование кэша:** Даже если эффект пометился как "возможно грязный" (MaybeDirty), если при обходе его зависимостей выяснится, что их версия не выросла (например, сеттер записал то же самое значение или изменения откатились), эффект "успокоится" (становится Clean) и не вызовет перерендер компонента. Это колоссальная экономия CPU в сложных формах.
