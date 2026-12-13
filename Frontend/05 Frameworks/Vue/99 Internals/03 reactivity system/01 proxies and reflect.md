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

# Proxy и Reflect (Under the Hood)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **Ловушки `get`/`set`** в `baseHandlers.ts`: `track(target, GET, key)` → `Reflect.get(target, key, receiver)` → если `isObject(res)`, вернуть `reactive(res)`.
- **`receiver` — это Proxy:** без его проброса геттер, читающий `this.bar`, обращался бы к сырому объекту, и вложенное свойство не трекалось бы.
- **`set`:** сначала `Reflect.set(target, key, value, receiver)`, затем `target === toRaw(receiver) && hasChanged(value, oldValue)` → `trigger(...)`.
- **Проверка `toRaw(receiver)`** глушит двойной `trigger` при прототипном наследовании одного реактивного объекта от другого.
- **Ленивая реактивность:** вложенные объекты оборачиваются только при чтении, поэтому `reactive(huge)` стоит O(1), а не рекурсивный обход.
- **Флаги `ReactiveFlags`** (`__v_isReactive` и др.) отдаются из `get` до `track`, без подписки; коллекции (`Map`/`Set`) идут мимо `baseHandlers` — в `collectionHandlers`.

## 2. Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant P as Proxy
    participant H as Handler
    participant R as Reflect
    participant T as Target
    Note over P: эффект читает proxy.fullName
    P->>H: get(target, fullName)
    H->>H: track(target, fullName)
    H->>R: Reflect.get(...)
    R->>T: вызывает getter fullName
    Note over R, T: this указывает на Proxy
    T-->>R: читает this.firstName
    R-->>P: trap на firstName
    Note over P, H: firstName тоже в track
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/reactive.ts` — Создание `Proxy`.
- `packages/reactivity/src/baseHandlers.ts` — Перехватчики (traps) для `Proxy`.
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Ключевой момент — использование `receiver` в `Reflect.get`. `receiver` — это инстанс Proxy. Если у нас есть вычисляемое свойство `get foo() { return this.bar }`, использование `Reflect.get(target, key, receiver)` пробросит `Proxy` в качестве `this`. Если бы мы использовали просто `target[key]`, `this` указывал бы на сырой объект, и обращение к `this.bar` не затрекалось бы!

```typescript
// packages/reactivity/src/baseHandlers.ts

class MutableReactiveHandler implements ProxyHandler<object> {
  get(target: object, key: string | symbol, receiver: object) {
    // 1. Возвращаем флаги ядра без трекинга (полезно для isReactive)
    if (key === ReactiveFlags.IS_REACTIVE) {
      return true
    }

    // 2. Трекаем зависимость (запоминаем, кто читает свойство)
    track(target, TrackOpTypes.GET, key)

    // 3. Возвращаем значение через Reflect с пробросом receiver (Proxy)
    const res = Reflect.get(target, key, receiver)

    // 4. Ленивая реактивность: вложенные объекты становятся реактивными
    // ТОЛЬКО в момент обращения к ним. 
    if (isObject(res)) {
      return reactive(res) 
    }

    return res
  }

  set(target: object, key: string | symbol, value: unknown, receiver: object): boolean {
    const oldValue = (target as any)[key]
    
    // 1. Выполняем установку через Reflect
    const result = Reflect.set(target, key, value, receiver)

    // 2. Если значение реально изменилось - триггерим
    if (target === toRaw(receiver) && hasChanged(value, oldValue)) {
      trigger(target, TriggerOpTypes.SET, key, value, oldValue)
    }

    return result
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Ленивая инициализация вложенных Proxy:** В Vue 2 все вложенные объекты рекурсивно обходились при старте (O(n) времени). Во Vue 3 вложенные объекты оборачиваются в Proxy **только при доступе к ним** (через `get`). Это делает `reactive(hugeData)` практически бесплатным (O(1)).
- **Проблема `target === toRaw(receiver)`:** Проверка в сеттере нужна для обработки прототипного наследования. Если один реактивный объект прототипно наследует другой реактивный объект, сеттер сработает дважды. Эта проверка отсекает дублирование вызовов `trigger`, гарантируя, что мы триггерим только сам объект, а не его прототип.
- **Встроенные объекты (Map, Set):** Для них `Proxy` не может перехватывать операции вроде `Map.prototype.get` напрямую через `baseHandlers`. Требуются специальные обработчики `collectionHandlers`, которые подменяют методы (monkey-patching) и вручную вызывают `track` и `trigger`.
