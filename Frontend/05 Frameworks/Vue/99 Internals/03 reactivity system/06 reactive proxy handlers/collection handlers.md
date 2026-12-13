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

# Collection Handlers (Set, Map)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`get`-трап отдаёт методы из `mutableInstrumentations`,** а не из прототипа: нативный `map.get` на Proxy бросает "incompatible receiver" (внутренний слот `[[MapData]]`).
- **Каждый инструментированный метод берёт `toRaw(this)`** и вручную вызывает `track(target, GET, key)` / `trigger(...)` на сыром объекте.
- **`set`/`add` различают `ADD` и `SET`** по `target.has(key)` и триггерят только при `hasChanged`; в коллекцию кладётся `toRaw(value)` — без «реактивной матрёшки».
- **`has`/`delete` ищут и по реактивному ключу, и по `toRaw(key)`** — иначе `set.delete(rawObj)` не находил бы обёрнутый объект.
- **Итераторы (`entries`, `keys`, `values`, `forEach`)** — кастомные генераторы с ленивой обёрткой значений в `reactive`.
- **`WeakMap`/`WeakSet`** не итерируются и не имеют `clear` — их инструментация сводится к `get`/`set`/`has`/`delete`.

## 2. Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant App
    participant P as Proxy(Map)
    participant CH as CollectionHandlers
    participant Target as Raw Map

    App->>P: map.set('key', value)
    P->>CH: get trap returns `instrumented.set`
    CH->>CH: trigger('key', ADD/SET)
    CH->>Target: target.set('key', value)
    Target-->>App: returns Map instance
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/collectionHandlers.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

В `collectionHandlers` Proxy ловушка `get` просто перенаправляет вызов на словарь кастомных методов (`instrumentations`):

```typescript
// Упрощенный код из packages/reactivity/src/collectionHandlers.ts

const mutableInstrumentations: Record<string, Function> = {
  get(this: MapTypes, key: unknown) {
    const target = toRaw(this)
    track(target, TrackOpTypes.GET, key) // Вручную трекаем
    return target.get(key) // Вызываем на сыром объекте!
  },
  
  set(this: MapTypes, key: unknown, value: unknown) {
    const target = toRaw(this)
    const hadKey = target.has(key)
    const oldValue = target.get(key)
    
    // Внимание: перед вставкой значения в Map мы должны 
    // превратить его в сырой объект, чтобы избежать "реактивной матрешки"
    const rawValue = toRaw(value)
    const result = target.set(key, rawValue)
    
    if (!hadKey) {
      trigger(target, TriggerOpTypes.ADD, key, value)
    } else if (hasChanged(value, oldValue)) {
      trigger(target, TriggerOpTypes.SET, key, value, oldValue)
    }
    return this // Возвращаем Proxy (chaining)
  }
}

export const mutableCollectionHandlers: ProxyHandler<CollectionTypes> = {
  get: (target, key, receiver) => {
    if (hasOwn(mutableInstrumentations, key)) {
      return Reflect.get(mutableInstrumentations, key, receiver)
    }
    return Reflect.get(target, key, receiver)
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Identity Hazzard (Проблема идентичности):** Вы можете добавить `reactive(obj)` в `Set`. Но что если вы потом попытаетесь удалить сырой объект `set.delete(obj)`? Vue переопределяет методы поиска (`has`, `delete`), чтобы они искали как по реактивному объекту, так и по его "сырому" оригиналу.
- **Итераторы (entries, keys, values, forEach):** Для коллекций это особенно сложно. Если вы итерируете `Map`, каждый возвращаемый ключ и значение должны лениво оборачиваться в реактивный `Proxy`. Для этого Vue пишет кастомные генераторы, которые подменяют оригинальные итераторы.
- **Weak-коллекции:** `WeakMap` и `WeakSet` отслеживают `track` и `trigger` по ключу. Однако они не поддаются итерации и не имеют операторов очистки (`clear`), поэтому их `instrumentations` значительно проще.
