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

# Watch API Scheduler (Планировщик вотчеров)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`watch`/`watchEffect` создают тот же `ReactiveEffect(getter, scheduler)`,** что и рендер; разница — в `job` и режиме `flush`.
- **Выбор очереди:** `'sync'` → `scheduler = () => job()`, `'post'` → `queuePostRenderEffect(job, instance)`, `'pre'` (default) → `queueJob(job)`.
- **`job()`** проверяет `effect.active`, запускает `effect.run()`, сравнивает `hasChanged(newValue, oldValue) || deep` и только тогда вызывает `cb`.
- **Первый `effect.run()`** выполняется сразу в `doWatch` — это сбор начальных зависимостей; `immediate` влияет на вызов `cb`, не на подписку.
- **Очереди живут в `runtime-core`** (`scheduler.ts`), `reactivity` о них не знает — поэтому её можно использовать без Vue.
- **`queueJob`** дедуплицирует задачи (`includes`/`Set`) и считает глубину рекурсии (~100), прерывая «Maximum recursive updates».

## 2. Визуализация (Mermaid)

```mermaid
flowchart TD
    Mut[Мутация Реактивного Состояния] --> T["trigger()"]
    
    T --> Effect["Watcher Effect (flush: 'pre')"]
    
    Effect -->|Добавляет в очередь| Queue[Pre-flush Queue]
    
    Queue -->|"Microtask (Promise.then)"| ExecutePre[Выполнение Watcher Callback]
    
    ExecutePre --> Render["Render Component (Patch DOM)"]
    
    Render --> ExecutePost["Post-flush Queue (flush: 'post')"]
```

## 3. Ссылки на исходный код
- `packages/runtime-core/src/apiWatch.ts`
- `packages/runtime-core/src/scheduler.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

В `apiWatch.ts` создается `ReactiveEffect`. В качестве функции-инициализатора передается `getter` (то, что мы отслеживаем), а самое интересное происходит в передаваемом `scheduler` хуке:

```typescript
// Упрощенная реализация из packages/runtime-core/src/apiWatch.ts

function doWatch(source, cb, { flush }) {
  // ...
  let scheduler: EffectScheduler
  
  if (flush === 'sync') {
    // Синхронный вызов напрямую
    scheduler = () => job() 
  } else if (flush === 'post') {
    // В очередь ПОСЛЕ обновления DOM
    scheduler = () => queuePostRenderEffect(job, instance)
  } else {
    // По умолчанию ('pre'): В очередь ДО обновления DOM
    scheduler = () => queueJob(job)
  }

  const effect = new ReactiveEffect(getter, scheduler)

  const job = () => {
    if (!effect.active) return
    // Вызов геттера (трекаем заново)
    const newValue = effect.run()
    if (hasChanged(newValue, oldValue) || deep) {
      // Вызов пользовательского callback!
      cb(newValue, oldValue, onCleanup)
      oldValue = newValue
    }
  }

  // Первоначальный запуск для сбора зависимостей
  effect.run() 
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Разрыв Reactivity System и Runtime Core:** Само ядро `reactivity` (и `ReactiveEffect`) ничего не знает про очереди, DOM или `Promise.then`. Очереди реализованы в пакете `runtime-core`. Это позволяет использовать `reactivity` отдельно от Vue (например, в Node.js серверах) без накладных расходов планировщика DOM-рендера.
- **Дедупликация (Deduplication):** Функции `queueJob` проверяют массив на наличие дубликатов с помощью `Array.includes` (или `Set`). Если вотчер с одним и тем же ID триггерится 5 раз за один тик (Microtask), он будет добавлен в очередь только единожды.
- **Бесконечные циклы:** Если внутри callback-а вотчера мутируется то же самое свойство, за которым он наблюдает, это вызовет новый триггер, новую постановку в очередь и краш приложения ("Maximum recursive updates exceeded"). Шедулер имеет встроенный счетчик глубины рекурсии (около 100), чтобы ловить и прерывать такие баги с человекопонятной ошибкой.
