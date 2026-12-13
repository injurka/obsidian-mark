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

# Утечки памяти в системе реактивности (Memory Leaks Prevention)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`targetMap` — `WeakMap<any, KeyToDepMap>`** (`reactive.ts`): ключ-объект не удерживается, GC собирает `depsMap` вместе с ним.
- **Вторая линия — привязка эффектов:** `doWatch` захватывает `currentInstance` и пушит `effect` в `instance.effects`, при unmount они останавливаются.
- **Работает только при синхронном вызове в `setup()`:** после первого `await` `currentInstance` уже `null`, и эффект ни к чему не привязан.
- **Вне компонента без `effectScope`** эффект некому остановить — `watch`/`customRef` дают вечные подписки.
- **`onCleanup`/`onScopeDispose`** — единственный способ снять `addEventListener` и таймеры, созданные внутри эффекта.
- **Синглтоны** (`export const state = reactive({})`) живут весь процесс: накопленные в них данные GC не собирает.

## 2. Визуализация (Mermaid)

```mermaid
graph TD
    subgraph Правильный Жизненный Цикл ["Правильный Жизненный Цикл (No Leaks)"]
        Component -->|Синхронно в setup| Watch1["watch()"]
        Watch1 -->|Привязка| ComponentInstance
        ComponentInstance -->|Unmount| Cleanup[Автоматическая отписка]
    end

    subgraph MemoryLeak ["Ошибочный Жизненный Цикл (Memory Leak)"]
        Component2 -->|setTimeout / Async| Watch2["watch()"]
        Watch2 -->|Потеря контекста| GlobalScope[Global Space]
        Component2 -->|Unmount| DeadComponent[Компонент мертв]
        GlobalScope -.->|Удерживает в памяти| DeadComponent
    end
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/effect.ts` (`WeakMap targetMap`)
- `packages/runtime-core/src/apiWatch.ts` (привязка к `currentInstance`)
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Ключевой механизм безопасности ядра — `WeakMap`. 

```typescript
// packages/reactivity/src/reactive.ts

// targetMap использует объект в качестве ключа. 
// Если на 'target' больше нет ссылок, сборщик мусора V8 уничтожает 
// всю внутреннюю Map (KeyToDepMap), очищая Deps.
export const targetMap = new WeakMap<any, KeyToDepMap>()
```

Вторая линия обороны — привязка эффектов в компонентах:

```typescript
// packages/runtime-core/src/apiWatch.ts
function doWatch(...) {
  const instance = currentInstance // Захватываем текущий компонент
  
  const effect = new ReactiveEffect(...)
  
  if (instance) {
    // Внимание! Это работает только если watch вызван СИНХРОННО
    // пока currentInstance не занулён ядром.
    instance.effects.push(effect)
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Асинхронные Вотчеры:** Если вы пишете код вида `setTimeout(() => { watch(data, cb) }, 1000)` внутри `setup()`, к моменту вызова функции Vue уже уберет текущий компонент из глобальной переменной `currentInstance`. Вотчер не привяжется к компоненту и будет жить вечно (или пока вы вручную не вызовете функцию его остановки: `const unwatch = watch(...); unwatch()`).
- **Слушатели событий:** `watch` может создавать слушателей (`addEventListener`). Утечка не в самом `watch`, а в том, что DOM-узел держит ссылку на `callback` вотчера. Всегда используйте `onCleanup` внутри вотчера для `removeEventListener`.
- **Global Stores:** Реактивные объекты, возвращаемые из модулей (Singleton pattern, `export const state = reactive({})`), живут в течение всей жизни страницы. Если эти объекты аккумулируют данные без очистки, это приведет к постепенному исчерпанию оперативной памяти.
