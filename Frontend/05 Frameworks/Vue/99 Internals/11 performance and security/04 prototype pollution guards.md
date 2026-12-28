---
type: internal
tags:
  - vue/internals
  - vue/internals/performance
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Performance Optimization]]"
---

# Защита от Prototype Pollution в Реактивности

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Performance Optimization]].
> Версия исходников · [Vue 3.5.47 · baseHandlers.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)

- **`baseHandlers` перехватывают `get`/`set`/`has`/`ownKeys`** — все обращения к `reactive` идут через одну точку.
- **Ключи `ReactiveFlags`** (`__v_isRef`, `__v_isReactive`, `__v_skip`) разбираются отдельными ветками `get` и не трекаются.
- **`hasOwn(target, key)`** отделяет add от set и не даёт прототипным ключам маскироваться под собственные.

## 1. Концепция и Архитектура (Mental Model)

- **`baseHandlers` перехватывают `get`/`set`/`has`/`deleteProperty`/`ownKeys`**, поэтому все обращения к `reactive`-объекту проходят через одну точку.
- **Служебные ключи `ReactiveFlags`** (`__v_isRef`, `__v_isReactive`, `__v_isReadonly`, `__v_skip`) обрабатываются отдельными ветками `get` и не попадают в граф зависимостей.
- **`hadKey = hasOwn(target, key)`** разделяет add и set в `set`-хендлере: прототипные ключи не маскируются под собственные свойства.
- **Инвариант:** трекинг идёт по собственным ключам target, а служебные флаги читаются без `track` — иначе внутренние проверки сами создавали бы зависимости.

## 2. Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    state "Proxy set(target, key, value)" as SetTrap
    state "Is key '__proto__'?" as CheckProto
    state "Skip Proxy, throw or reflect" as Guard
    state "Normal set" as NormalSet

    SetTrap --> CheckProto
    CheckProto --> Guard: Да
    CheckProto --> NormalSet: Нет
    Guard --> [*]: Блокировка загрязнения
```

## 3. Ссылки на исходный код
- [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts) (Обработчики Proxy)
- [`packages/shared/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/index.ts) (Словари встроенных символов)

## 4. Разбор реализации (Code Deep Dive)

При создании прокси (`Proxy`) Vue перехватывает все операции `get` и `set`. Для защиты от уязвимостей и сбоев внутренней логики движка JS, некоторые ключи жестко игнорируются системой трекинга зависимостей.

```typescript
// packages/reactivity/src/baseHandlers.ts

const builtInSymbols = new Set(
  Object.getOwnPropertyNames(Symbol)
    .filter(key => key !== 'arguments' && key !== 'caller')
    .map(key => (Symbol as any)[key])
    .filter(isSymbol)
)

const isNonTrackableKeys = /*#__PURE__*/ makeMap(`__proto__,__v_isRef,__isVue`)

function createGetter(isReadonly = false, shallow = false) {
  return function get(target: Target, key: string | symbol, receiver: object) {
    // 1. Возврат внутренних флагов Vue (например, проверка isReactive)
    if (key === ReactiveFlags.IS_REACTIVE) {
      return !isReadonly
    }

    // ...

    const res = Reflect.get(target, key, receiver)

    // 2. ЗАЩИТА: Игнорируем __proto__ и встроенные символы.
    // Если этого не сделать, трекинг __proto__ может привести к
    // утечкам памяти или prototype pollution при глубоком мердже (merge).
    if (isSymbol(key) ? builtInSymbols.has(key) : isNonTrackableKeys(key)) {
      return res
    }

    if (!isReadonly) {
      track(target, TrackOpTypes.GET, key)
    }

    return res
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Блокировка `__proto__`:** В Vue 3 ключи `__proto__` намеренно исключены из системы отслеживания (`track()`). Во-первых, следить за изменением прототипа дорого и бессмысленно для UI фреймворка. Во-вторых, обход этих ключей предотвращает уязвимости в функциях вроде глубокого копирования и рекурсивной реактивности.
- **Встроенные `Symbol`:** Такие символы как `Symbol.iterator` не отслеживаются. Иначе, банальный `for...of` цикл над реактивным массивом вызывал бы подписку на сам итератор массива, что породило бы хаос в зависимостях и лишние перерендеры.
- **Reflect API:** Использование `Reflect.get(target, key, receiver)` вместо `target[key]` гарантирует, что если свойство является геттером, то `this` внутри геттера будет указывать на `receiver` (сам `Proxy`), что позволяет корректно отследить доступ к вложенным свойствам.

## Связанное

- [[Performance Optimization]]
