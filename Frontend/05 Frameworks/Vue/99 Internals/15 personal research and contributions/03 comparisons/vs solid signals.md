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

# Vue Reactivity (Proxies) vs Solid Signals

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · reactive.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Vue: `mutableHandlers.get` → `Reflect.get` + `track(target, TrackOpTypes.GET, key)` в глобальный `targetMap` (WeakMap), глубина — ленивое `reactive(res)`.
- Solid: `createSignal` держит `{ value, observers }` в замыкании, `read()` регистрирует текущего `Listener`, `write()` нотифицирует подписчиков; прокси нет (кроме store).
- Цена Vue: `Proxy` медленнее прямого вызова функции плюс аллокация `targetMap`; выигрыш — привычная мутация `state.count++`.
- `ref()` архитектурно ближе к сигналам: `RefImpl` построен на get/set-аксессорах, без `Proxy`.
- Деструктуризация реактивного объекта во Vue теряет связь с прокси (нужен `toRefs()`), у Solid кортеж функций деструктурируется безопасно.

## 2. Визуализация (Mermaid)
```mermaid
graph TD
    subgraph Vue [Vue: Proxy Interception]
        User[User Code: state.count] --> Proxy[Proxy 'get' Trap]
        Proxy --> TargetMap[Global targetMap: weakMap]
        TargetMap --> Dep["Dep: track()"]
    end

    subgraph Solid [Solid: Functional Signals]
        UserS["User Code: count()"] --> Signal["Closure: readSignal()"]
        Signal --> Subscriber["Global Observer: track()"]
    end
```

## 3. Ссылки на исходный код (Source Code References)
- Vue: [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts) (Proxy Handlers: `mutableHandlers`)
- Vue: [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts) (Имплементация, похожая на Signals)
- Solid: `solid/src/reactive/signal.ts` (`createSignal`, `readSignal`)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Как отличается трекинг (упрощенно):

**Vue (Proxy based):**
```typescript
const mutableHandlers: ProxyHandler<object> = {
  get(target: object, key: string | symbol, receiver: object) {
    const res = Reflect.get(target, key, receiver)
    track(target, TrackOpTypes.GET, key) // <- Глобальный словарь targetMap
    // Ленивое проксирование глубоких объектов
    return isObject(res) ? reactive(res) : res
  },
  set(target, key, value, receiver) {
    const result = Reflect.set(target, key, value, receiver)
    trigger(target, TriggerOpTypes.SET, key, value)
    return result
  }
}
```

**Solid (Closure based):**
```typescript
function createSignal(value) {
  const s = { value, observers: null };
  const read = () => {
    const listener = Listener; // Текущий контекст эффекта
    if (listener) registerGraph(listener, s);
    return s.value;
  };
  const write = (nextValue) => {
    s.value = nextValue;
    notifyObservers(s);
  };
  return [read, write];
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Деструктуризация**: Во Vue деструктуризация реактивного объекта `const { count } = state` ломает реактивность, так как извлекается примитив, и связь с `Proxy` теряется. Приходится использовать `toRefs()`. В Solid `createSignal` изначально возвращает кортеж (tuple) функций, деструктуризация безопасна.
- **Overhead**: `Proxy` в V8 работает медленнее, чем вызов обычной функции (Solid). Также Vue требуется аллокация `WeakMap` (`targetMap`) для связи оригинального объекта с его `Dep`. Solid хранит подписчиков прямо в замыкании (closure) сигнала, экономя память и время доступа.
- **Унификация во Vue**: Чтобы эмулировать сигналы (особенно для примитивов), Vue использует `ref()`, который под капотом использует не `Proxy`, а обычные get/set аксессоры в классе `RefImpl`. Это делает `ref` архитектурно почти идентичным `createSignal` из Solid.
