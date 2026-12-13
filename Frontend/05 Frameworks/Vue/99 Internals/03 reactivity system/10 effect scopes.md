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

# Effect Scopes (Области видимости эффектов)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`activeEffectScope`** — глобальная переменная-стек: `scope.run(fn)` ставит себя активным и восстанавливает предыдущий в `finally`.
- **Конструктор `ReactiveEffect`** при активном скоупе пушит себя в `scope.effects`; `effectScope(true)` создаёт detached-скоуп, не привязанный к родителю.
- **`scope.stop()`** проходит `effects` (`effect.stop()` → unlink) и `cleanups` (`onScopeDispose`), затем выставляет `_active = false`.
- **Вложенные скоупы** собираются в `scope.scopes`, и `stop()` останавливает детей.
- **У компонента свой `EffectScope`** (`instance.scope`), поэтому `watch`/`computed` из `setup` умирают при unmount.
- **`onScopeDispose`** — тот же механизм очистки, но без привязки к инстансу компонента (для библиотек и сторов).

## 2. Визуализация (Mermaid)

```mermaid
classDiagram
    class EffectScope {
        +boolean active
        +ReactiveEffect[] effects
        +EffectScope[] scopes
        +run(fn)
        +stop()
    }
    
    class GlobalState {
        +EffectScope activeEffectScope
    }
    
    EffectScope --> EffectScope : nested scopes
    GlobalState --> EffectScope : current context
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/effectScope.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Модель `EffectScope` поразительно похожа на модель самих эффектов: она использует стек (через глобальную переменную) для отслеживания вложенности.

```typescript
// packages/reactivity/src/effectScope.ts

export let activeEffectScope: EffectScope | undefined

export class EffectScope {
  private _active = true
  effects: ReactiveEffect[] = []
  cleanups: (() => void)[] = []

  run<T>(fn: () => T): T | undefined {
    if (this._active) {
      const currentEffectScope = activeEffectScope
      activeEffectScope = this // Делаем себя активным
      try {
        return fn() // Все created эффекты попадут в this.effects!
      } finally {
        activeEffectScope = currentEffectScope // Восстанавливаем
      }
    }
  }

  stop(fromParent?: boolean) {
    if (this._active) {
      // 1. Останавливаем все эффекты (вызовет unlink зависимостей)
      for (let i = 0, l = this.effects.length; i < l; i++) {
        this.effects[i].stop()
      }
      // 2. Вызываем пользовательские onScopeDispose
      for (let i = 0, l = this.cleanups.length; i < l; i++) {
        this.cleanups[i]()
      }
      this._active = false
    }
  }
}

// В конструкторе ReactiveEffect есть такая логика:
// if (activeEffectScope) { activeEffectScope.effects.push(this) }
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Использование в Pinia:** Хранилища Pinia (Stores) под капотом создают собственный `effectScope(true)` (detached scope, независимый от текущего компонента). Поэтому computed-свойства в сторе не умирают вместе с компонентом, который первым их использовал.
- **Detached Scopes:** Если вызвать `effectScope(true)`, новый скоуп не будет добавлен в массив потомков текущего активного скоупа. Это полезно для создания глобальных синглтонов реактивности, которые должны жить вечно (или управляться вручную), даже если инициализируются внутри компонента.
- **Хук `onScopeDispose`:** Аналог `onUnmounted`, но для скоупов. Позволяет сторонним библиотекам очищать свои подписки (например, WebSocket соединения), не привязываясь к архитектуре компонентов.
