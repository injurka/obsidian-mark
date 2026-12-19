---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-13
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# 02 Runtime Vapor: effect vs renderEffect

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Сырой `effect` не годится для DOM:** нет планировщика, нет привязки к инстансу компонента, нет хуков обновления.
- **`renderEffect` — надстройка над `watchEffect`** из `runtime-core`, привязанная к владельцу/scope компонента.
- **Планирование:** обновления батчатся через job queue в микротаске (`nextTick`) — N мутаций в одном тике дают один проход по DOM.
- **Lifecycle:** эффект встроен в `onBeforeUpdate`/`onUpdated` и останавливается вместе со scope при размонтировании.
- **Гранулярность:** в VDOM один render-effect на компонент, в Vapor — по эффекту на биндинг.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant State as Reactive State
    participant RE as renderEffect
    participant Scheduler as Scheduler (Queue)
    participant DOM as Browser DOM

    State->>RE: State Mutation (count++)
    RE->>Scheduler: Queue job (async)
    State->>RE: State Mutation (count++)
    RE->>Scheduler: Queue job (deduplicated)
    
    note over Scheduler: Microtask (Promise.resolve)
    
    Scheduler->>RE: Execute queued jobs
    RE->>DOM: setText(node, count)
```

## Списки исходного кода (Source Code References)

- `packages/reactivity/src/effect.ts` — Базовый класс `ReactiveEffect`.
- `packages/runtime-vapor/src/renderWatch.ts` — Реализация `renderEffect` в Vapor.
- `packages/runtime-core/src/scheduler.ts` — Очередь микротасков (используется совместно).

## Разбор реализации (Code Deep Dive)

В Vapor Mode функция `renderEffect` является надстройкой над `watchEffect` из `runtime-core`.

```typescript
// packages/runtime-vapor/src/renderWatch.ts (упрощенно)

import { effect, ReactiveEffect } from '@vue/reactivity'
import { queuePostRenderEffect } from './scheduler'

export function renderEffect(fn: () => void) {
  // Получаем текущий Vapor компонент
  const instance = currentInstance 
  
  // Создаем эффект с кастомным планировщиком
  const _effect = new ReactiveEffect(
    fn, 
    () => {
      // Это scheduler коллбэк. Он сработает при trigger()
      // Вместо немедленного выполнения fn(), мы кладем задачу в очередь
      queueJob(job)
    }
  )
  
  const job = () => {
    // 1. Вызов onBeforeUpdate хуков
    // 2. Выполнение самого эффекта (обновление DOM)
    _effect.run()
    // 3. Вызов onUpdated хуков
  }
  
  // Инициализационный запуск
  _effect.run()
  
  // Привязка к жизненному циклу компонента для сборки мусора
  if (instance) {
    instance.effects.push(_effect)
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Pre vs Post Flush:** Эффекты рендеринга во Vue обычно выполняются "pre-flush" (до того, как пользовательские `watch` эффекты отработают). Это гарантирует, что к моменту работы пользовательского кода DOM уже обновлен и консистентен.
2. **Память (Memory Leaks):** Если бы `renderEffect` не привязывался к массиву `instance.effects`, он бы жил вечно в памяти (так как держал бы ссылку на реактивное состояние). При `unmount` компонента Vapor проходит по массиву `effects` и вызывает `effect.stop()`, отписывая их от всех зависимостей.
3. **Error Handling:** Внутри `job` функции обернуты в `callWithErrorHandling` (глобальный перехватчик ошибок Vue), чтобы ошибка в одном элементе (например, вызов несуществующего метода при рендеринге) не "валила" весь цикл обновления всего приложения.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
