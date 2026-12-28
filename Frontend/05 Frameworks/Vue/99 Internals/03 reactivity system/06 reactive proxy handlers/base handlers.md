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

# Base Handlers (Объекты)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · baseHandlers.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts). Примеры показывают поведение этой версии.

## 1. Концепция и Архитектура (Mental Model)

- **`mutableHandlers`** — набор трапов: `get`/`set` (track/trigger), `has` (`in`), `ownKeys` (`Object.keys` и `for...in`), `deleteProperty`.
- **`has`** трекает `TrackOpTypes.HAS` по ключу, пропуская встроенные символы (`Symbol.iterator`, `Symbol.toStringTag`).
- **`ownKeys`** отслеживает `ITERATE_KEY` для объекта и `length` для массива.
- **Добавление свойства (`ADD`)** триггерит и сам ключ, и `ITERATE_KEY` — иначе `v-for` не увидит новый ключ.
- **`deleteProperty`** триггерит `DELETE` только если ключ существовал (`hasOwn` до `Reflect.deleteProperty`).

## 2. Визуализация (Mermaid)

```mermaid
flowchart LR
    Operation --> Proxy

    Proxy -->|obj.key| getTrap[get]
    Proxy -->|obj.key = val| setTrap[set]
    Proxy -->|'key' in obj| hasTrap[has]
    Proxy -->|"Object.keys()"| ownKeysTrap[ownKeys]
    Proxy -->|delete obj.key| deletePropertyTrap[deleteProperty]

    getTrap --> track("track(GET)")
    hasTrap --> track("track(HAS)")
    ownKeysTrap --> trackITER("track(ITERATE)")

    setTrap --> trigger("trigger(SET / ADD)")
    deletePropertyTrap --> trigger("trigger(DELETE)")
```

## 3. Ссылки на исходный код
- [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts)
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Ниже сокращённая модель обработчиков объекта. В исходнике методы распределены между `BaseReactiveHandler` и `MutableReactiveHandler`.

```typescript
// packages/reactivity/src/baseHandlers.ts

const mutableHandlers: ProxyHandler<object> = {
  get(target, key, receiver) { /* Reflect.get, затем track для отслеживаемого поля */ },

  set(target, key, value, receiver) { /* trigger + Reflect.set */ },

  // Оператор "in"
  has(target, key) {
    const result = Reflect.has(target, key)
    if (!isSymbol(key) || !builtInSymbols.has(key)) {
      track(target, TrackOpTypes.HAS, key) // Регистрируем подписку
    }
    return result
  },

  // Итерация Object.keys(obj) или for...in
  ownKeys(target) {
    // В отличие от обычных свойств, итерация не имеет конкретного ключа.
    // Поэтому Vue использует специальный символ ITERATE_KEY.
    track(target, TrackOpTypes.ITERATE, isArray(target) ? 'length' : ITERATE_KEY)
    return Reflect.ownKeys(target)
  },

  deleteProperty(target, key) {
    const hadKey = hasOwn(target, key)
    const result = Reflect.deleteProperty(target, key)
    if (result && hadKey) {
      trigger(target, TriggerOpTypes.DELETE, key, undefined)
    }
    return result
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Проблема `ITERATE_KEY`:** Когда мы вызываем `Object.keys(obj)`, мы подписываемся на `ITERATE_KEY` объекта. Позже, когда мы добавляем НОВОЕ свойство в объект (например `obj.newProp = 1`), `set` ловушка увидит, что это не просто изменение существующего, а *добавление* нового свойства (ADD). В этом случае триггерится не только `newProp`, но и `ITERATE_KEY`, что заставит заново перерисоваться списки `v-for`!
- **Встроенные символы:** Вы могли заметить проверку `!builtInSymbols.has(key)` внутри `has` и `get`. Vue игнорирует трекинг для встроенных символов JS (например, `Symbol.iterator`, `Symbol.toStringTag`), чтобы не ломать нативную работу движка при использовании реактивных объектов в `for...of` или `toString()`.

Чтение ключей через `Object.keys` отличается от перебора значений массива. Последний разобран в [[array instrumentations]].
