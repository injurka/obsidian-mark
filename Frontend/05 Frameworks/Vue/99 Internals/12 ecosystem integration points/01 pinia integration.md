---
type: internal
tags:
  - vue/internals
  - vue/internals/ecosystem
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Pinia]]"
---

# Внутренняя архитектура Pinia и интеграция с реактивностью Vue

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Pinia]].
> Версия исходников · [Vue 3.5.47 · effectScope.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effectScope.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- `createPinia()` собирает: корневой `effectScope(true)` (`_e`), `ref({})` как `state` (важно для SSR-гидратации), `_s: Map` кэша инстансов сторов и `install`, который делает `app.provide(piniaSymbol, pinia)` + `app.config.globalProperties.$pinia`.
- Каждый стор исполняется внутри `pinia._e.run(...)` и собственного дочернего `effectScope()`; `pinia._e.stop()` снимает все трекеры и сайд-эффекты разом (SSR/HMR).
- Setup-store: обход возвращённого объекта, условие `isRef(prop) && !isComputed(prop) || isReactive(prop)` → монтирование в `pinia.state.value[$id][key]`, затем `reactive(setupStore)` и запись в `_s`.
- Инстанс Pinia обёрнут в `markRaw` — inject не затягивает его в реактивный обход.
- В SSR `createPinia` вызывается на каждый запрос: изоляция через `app.provide` → `inject`, глобальные стор-синглтоны запрещены (cross-request pollution).

## 2. Визуализация (Mermaid)
```mermaid
classDiagram
    class App {
      +provide(piniaKey, pinia)
    }
    class Pinia {
      +EffectScope scope
      +Ref state (Global Root State)
      +_s Map (Store instances)
    }
    class Store {
      +reactive() (state + getters)
      +Actions
    }
    class Component {
      +useStore()
      +inject(piniaKey)
    }

    App --> Pinia : App plugin (app.use)
    Pinia *-- Store : stores inside _s map
    Component --> Pinia : injects
    Component --> Store : reads reactive proxy
```

## 3. Ссылки на исходный код (Source Code References)
- `pinia/src/rootStore.ts` (Создание корневого экземпляра Pinia и плагина)
- `pinia/src/store.ts` (Функция `defineStore`, создание `setup` и `options` сторов)
- [`packages/reactivity/src/effectScope.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effectScope.ts) (API управления эффектами в Vue Core, на котором строится Pinia)
- Канон: [[Vue Router 5]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Pinia регистрируется как плагин и создает глобальное хранилище всех состояний в одном корневом `ref`. Это критично для SSR-гидратации.

```typescript
// pinia/src/rootStore.ts (упрощенно)
export function createPinia(): Pinia {
  // Изолируем все сторы в одном глобальном EffectScope
  const scope = effectScope(true)

  // Корневой state (ref словаря), куда монтируются все сторы
  const state = scope.run<Ref<Record<string, StateTree>>>(() => ref({}))!

  const pinia: Pinia = markRaw({
    install(app: App) {
      pinia._a = app
      app.provide(piniaSymbol, pinia)
      app.config.globalProperties.$pinia = pinia
    },
    state,
    _s: new Map(), // Кэш инстансов сторов
    _e: scope,     // Корневой scope
  })

  return pinia
}
```

Когда компонент вызывает `useStore()`, Pinia проверяет кэш. Если стор не создан, он инициализируется. Внутри `setup`-стора Pinia перехватывает возвращаемый объект.

```typescript
// pinia/src/store.ts (концепт setup store)
function createSetupStore($id, setup, pinia) {
  let scope!

  // Создаем дочерний EffectScope для конкретного стора
  const setupStore = pinia._e.run(() => {
    scope = effectScope()
    return scope.run(() => setup())
  })!

  // Мапим возвращенные ref/reactive/computed свойства в store
  for (const key in setupStore) {
    const prop = setupStore[key]
    if (isRef(prop) && !isComputed(prop) || isReactive(prop)) {
      // Монтируем состояние в глобальный root state Pinia
      pinia.state.value[$id][key] = prop
    }
  }

  const store = reactive(setupStore)
  pinia._s.set($id, store) // Кэшируем стор
  return store
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Использование `effectScope`:** До появления `effectScope` в Vue 3.2, глобальные реактивные объекты в плагинах могли вызывать утечки памяти (Memory Leaks), так как `computed` и `watch` не знали, к какому компоненту они привязаны. Pinia использует `effectScope` для сборки мусора (GC): при вызове `pinia._e.stop()` все трекеры и сайд-эффекты всех сторов уничтожаются одновременно (важно для SSR и HMR).
- **`markRaw` для экземпляра Pinia:** Инстанс Pinia помечается `markRaw()`. Это предотвращает систему реактивности Vue от глубокого обхода (deep traverse) самого объекта Pinia при внедрении (inject), что экономит CPU циклы при инстанцировании приложения.
- **Cross-Request State Pollution:** В SSR среде используется функция `createPinia` на каждый запрос. Глобальные сторы (модули-одиночки) запрещены, так как Node.js процесс долгоживущий. Pinia привязывает инстансы сторов к контексту запроса (через `app.provide` -> `inject`), полностью исключая шаринг стейта между пользователями.
