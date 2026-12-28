---
type: internal
tags:
  - vue/internals
  - vue/internals/legacy
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue 2 to Vue 3 Migration]]"
---

# Object.defineProperty vs Proxy (Смена парадигмы реактивности)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue 2 to Vue 3 Migration]].
> Версия исходников · [Vue 3.5.47 · reactive.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Vue 2: `defineReactive(obj, key, val)` замыкает `Dep` на каждый ключ и рекурсивно зовёт `observe(val)` при инициализации — eager, деструктивно, добавление/удаление ключей и индексы массивов не отслеживаются.
- Vue 3: `createGetter` на `Reflect.get` + `track(target, TrackOpTypes.GET, key)`; вложенные объекты заворачиваются только при чтении (`isObject(res) → reactive(res)`) — lazy.
- `proxyMap` (WeakMap) кэширует созданные прокси: `obj.a` не порождает новую обёртку, GC освобождает запись вместе с raw-объектом.
- Идентичность: `reactive(raw)` всегда отдаёт уже существующий прокси, `__v_raw` даёт доступ к оригинальному таргету.
- Массивы: во Vue 2 патчились методы (`push`/`splice`); в Vue 3 `Proxy` ловит `length` и индексы, но `includes`/`indexOf` получают обёртки, чтобы сравнивать raw и proxy.

## 2. Визуализация (Mermaid)
Сравнение времени инициализации (Eager vs Lazy).

```mermaid
sequenceDiagram
    participant User
    participant Vue2 as Vue 2 (defineProperty)
    participant Vue3 as Vue 3 (Proxy)

    User->>Vue2: reactive({ a: { b: { c: 1 } } })
    Note over Vue2: Eager Traversal
    Vue2-->>Vue2: defineProperty(a)
    Vue2-->>Vue2: defineProperty(b)
    Vue2-->>Vue2: defineProperty(c)
    Vue2-->>User: returns Observer object

    User->>Vue3: reactive({ a: { b: { c: 1 } } })
    Note over Vue3: Lazy Traversal
    Vue3-->>Vue3: new Proxy(target)
    Vue3-->>User: returns Proxy

    User->>Vue3: access obj.a
    Vue3-->>Vue3: get trap -> create Proxy for 'a'
```

## 3. Ссылки на исходный код (Source Code References)
- **Vue 2 (Observer):** `src/core/observer/index.ts`
- **Vue 3 (Reactive):** [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts)
- **Vue 3 (Base Handlers):** [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts)
- Канон: [[Vue 2 to Vue 3 Migration]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)

Во Vue 2 каждый ключ объекта переписывался, замыкая внутри себя экземпляр `Dep` (зависимость).

```typescript
// Vue 2 - src/core/observer/index.ts (Упрощенно)
export function defineReactive(obj: Object, key: string, val: any) {
  const dep = new Dep() // Замыкание для каждого ключа!

  // Рекурсивный обход ВЕСЬМА дорог для больших объектов (на старте)
  observe(val)

  Object.defineProperty(obj, key, {
    get() {
      dep.depend() // Сбор зависимостей
      return val
    },
    set(newVal) {
      val = newVal
      dep.notify() // Триггер обновлений
    }
  })
}
```

Во Vue 3 `Proxy` перехватывает доступ. Если возвращаемое значение является объектом, оно заворачивается в прокси *на лету* (Lazy Reactivity).

```typescript
// Vue 3 - packages/reactivity/src/baseHandlers.ts (Упрощенно)
function createGetter(isReadonly = false, shallow = false) {
  return function get(target: Target, key: string | symbol, receiver: object) {
    const res = Reflect.get(target, key, receiver)

    // Сбор зависимостей через глобальный targetMap
    if (!isReadonly) {
      track(target, TrackOpTypes.GET, key)
    }

    if (shallow) return res

    // ЛЕНИВАЯ РЕАКТИВНОСТЬ: Рекурсия происходит только при ЧТЕНИИ свойства
    if (isObject(res)) {
      return isReadonly ? readonly(res) : reactive(res)
    }

    return res
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **`proxyMap` (WeakMap Cache):** Чтобы не создавать новый `Proxy` при каждом обращении к `obj.a`, Vue 3 кэширует уже созданные прокси в глобальном `WeakMap` (`proxyMap`). `WeakMap` используется для избежания утечек памяти (GC может очистить исходный объект, если на него нет ссылок).
- **Массивы:** Во Vue 2 для массивов приходилось "патчить" методы (`push`, `pop`, `splice`), так как `defineProperty` не ловит изменение `length` или индексов. В Vue 3 `Proxy` нативно перехватывает изменения массивов. Однако для методов вроде `indexOf` или `includes` во Vue 3 добавлены специальные обертки, чтобы поиск работал корректно как с raw-объектами, так и с proxy.
- **Identity Hazard (`obj !== reactive(obj)`):** Прокси не равен исходному объекту по ссылке. Vue 3 решает это, всегда возвращая существующий прокси, если `reactive()` вызывают на уже реактивном объекте, а в геттерах проверяет специальный флаг `__v_raw` для доступа к оригинальному таргету.
