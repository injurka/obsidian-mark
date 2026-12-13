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

# Computed in Vue 3.4+ (Dirty Levels)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`ComputedRefImpl` — одновременно `Subscriber` и источник `Dep`:** внутри `effect` с геттером, снаружи `dep` для своих подписчиков.
- **`get value()`:** `trackRefValue(this)` → `refreshComputed(effect)` (обход зависимостей и обновление версий) → тяжёлый геттер запускается только при `_dirty`.
- **После прогона `hasChanged(_value, newValue)`:** при равенстве `version` не растёт, и подписчики получают bailout без перерисовки.
- **Computed триггерит подписчиков уровнем `MaybeDirty`,** откладывая решение о пересчёте до чтения `.value`.
- **`_dirty` сбрасывается после прогона,** а `dep.version = ++globalVersion` — только при реальном изменении результата.
- **Цикл ловится в `refreshComputed`:** в DEV — ошибка, в PROD цикл разрывается старым значением, чтобы не подвесить вкладку.

## 2. Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant Source as ref(0)
    participant C1 as Computed (Source % 2)
    participant Render as Component Render

    Source->>C1: value = 2. trigger()
    C1->>C1: my version = global (no re-calc yet)
    C1->>Render: trigger(MaybeDirty)
    
    Note over Render: Render Effect starts...
    Render->>C1: get value()
    
    C1->>C1: Check Source version. It's > my version!
    C1->>C1: re-evaluate (2 % 2 === 0)
    
    Note over C1: Result is STILL 0. My Value didn't change!
    C1->>C1: update my global version = current
    
    C1-->>Render: returns 0.
    Note over Render: Render sees value is same, ignores update.
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/computed.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Код `ComputedRefImpl` в версии 3.4+ сильно видоизменился. 

```typescript
// packages/reactivity/src/computed.ts (Vue 3.4+)

export class ComputedRefImpl<T> {
  // ...
  get value() {
    // 1. Кто-то читает наш Computed.
    const link = trackRefValue(this)
    
    // 2. Если у нас статус MaybeDirty, мы должны проверить зависимости!
    if (link && link.dep!.version === 0 /* ... упрощение ... */) {
      // Обходим все зависимости (например, другие Computed),
      // заставляя ИХ перепроверить свои кэши и обновить версии.
      refreshComputed(this.effect)
    }

    // 3. После refreshComputed, если хотя бы одна зависимость
    // реально поменяла значение (ее версия > нашей), _dirty станет true.
    if (this._dirty || !this.effect.deps) {
      // Только теперь запускаем тяжелый getter()
      const newValue = this.effect.run()!
      
      // 4. ГЛАВНАЯ МАГИЯ: Изменился ли результат?
      if (hasChanged(this._value, newValue)) {
        this._value = newValue
        this.dep!.version = ++globalVersion // Апаем свою версию!
      }
      this._dirty = false
    }

    return this._value
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **O(1) bailout:** Если Computed возвращает тот же самый результат, несмотря на то, что зависимости внутри него дёргались, его `version` не увеличится. Соответственно, рендер-функция, которая читает этот Computed, увидит старую версию и "выйдет" (bailout) из процесса перерисовки DOM. Это колоссальный скачок производительности в масштабах больших энтерпрайз-приложений.
- **Циклические зависимости:** Vue отслеживает, если Computed ссылается сам на себя в процессе `refreshComputed`. В таком случае выбрасывается ошибка в DEV-моде, а в PROD цикл просто разрывается (возвращается undefined/старое значение), предотвращая зависание вкладки браузера.
