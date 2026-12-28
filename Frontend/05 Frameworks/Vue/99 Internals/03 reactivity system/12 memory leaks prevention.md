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
> Версия исходников · [Vue 3.5.47 · dep.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts). Примеры показывают поведение этой версии.

## 1. Концепция и Архитектура (Mental Model)

- **`targetMap` — `WeakMap<any, KeyToDepMap>`** (`dep.ts`): ключ-объект не удерживается, GC собирает `depsMap` вместе с ним.
- Синхронно созданный в `setup()` наблюдатель попадает в активный `EffectScope` компонента. При размонтировании Vue останавливает этот scope.
- После асинхронной границы проверьте контекст. В `<script setup>` компилятор восстанавливает его после top-level `await`. Для произвольного колбэка таймера такой гарантии нет.
- У наблюдателей, созданных вне scope, сохраняйте функцию остановки. Подписки и таймеры очищайте через `onCleanup` или `onScopeDispose`.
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
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) (`WeakMap targetMap`)
- [`packages/runtime-core/src/apiWatch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts) (привязка к `currentInstance`)
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Ключевой механизм безопасности ядра — `WeakMap`.

```typescript
// packages/reactivity/src/dep.ts

// targetMap использует объект в качестве ключа.
// Если на 'target' больше нет ссылок, сборщик мусора V8 уничтожает
// всю внутреннюю Map (KeyToDepMap), очищая Deps.
export const targetMap = new WeakMap<any, KeyToDepMap>()
```

Создание `ReactiveEffect` учитывает `activeEffectScope` в [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts). При размонтировании компонента рендерер вызывает `instance.scope.stop()`. Отдельный scope можно создать и остановить вручную.

```ts
import { effectScope, ref, watch } from 'vue'

const count = ref(0)
const scope = effectScope()
scope.run(() => {
  watch(count, value => console.log(value), { flush: 'sync' })
})
count.value++ // 1
scope.stop()
count.value++ // подписка уже остановлена
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Асинхронные Вотчеры:** Если вы пишете код вида `setTimeout(() => { watch(data, cb) }, 1000)` внутри `setup()`, к моменту вызова функции Vue уже уберет текущий компонент из глобальной переменной `currentInstance`. Вотчер не привяжется к компоненту и будет жить вечно (или пока вы вручную не вызовете функцию его остановки: `const unwatch = watch(...); unwatch()`).
- **Слушатели событий:** `watch` может создавать слушателей (`addEventListener`). Утечка не в самом `watch`, а в том, что DOM-узел держит ссылку на `callback` вотчера. Всегда используйте `onCleanup` внутри вотчера для `removeEventListener`.
- **Global Stores:** Реактивные объекты, возвращаемые из модулей (Singleton pattern, `export const state = reactive({})`), живут в течение всей жизни страницы. Если эти объекты аккумулируют данные без очистки, это приведет к постепенному исчерпанию оперативной памяти.
