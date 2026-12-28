---
type: internal
tags:
  - vue/internals
  - vue/internals/tracing
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Трассировка Reactivity Trigger

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · baseHandlers.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- `createSetter` сравнивает `hasChanged(value, oldValue)` и только при реальном изменении зовёт `trigger(target, TriggerOpTypes.SET, key, value, oldValue)`.
- `trigger` разворачивает `targetMap.get(target)` → `depsMap.get(key)`, инкрементит `dep.version++` (для computed) и вызывает `triggerEffects(dep, type)`.
- 3.4+: подписчики — двусвязный список `Link` (`dep.subs`, `link.nextSub`/`prevSub`), а не `Set`; узлы переиспользуются, нагрузка на GC падает.
- Эффекты с `scheduler` (компонентные) не исполняются синхронно, а уходят в `queueJob` и флашатся микротаской в `scheduler.ts`.
- `trackOpBit = 1 << trackDepth` помечает deps, уже собранные в текущем цикле, — защита от повторного track внутри trigger.
- Глобальный счётчик версий: если версия не изменилась, `computed` не обходит граф зависимостей вообще.

## 2. Визуализация (Mermaid)
```mermaid
stateDiagram-v2
    [*] --> Proxy_Set: obj.count = 2
    Proxy_Set --> Trigger: Reflect.set()
    Trigger --> Effect_Link: Обход двусвязного списка подписчиков
    Effect_Link --> Scheduler: effect.trigger() / effect.dirty = true
    Scheduler --> JobQueue: queueJob(effect.fn)
    JobQueue --> ComponentRender: flushJobs() (NextTick)
    ComponentRender --> [*]: Обновление VDOM
```

## 3. Ссылки на исходный код (Source Code References)
- Обработчики Proxy: [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts)
- Ядро реактивности (track/trigger): [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- Планировщик (Scheduler): [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Перехватчик мутаций `set` триггерит обновление:
```typescript
// packages/reactivity/src/baseHandlers.ts
function createSetter(shallow = false) {
  return function set(target: object, key: string | symbol, value: unknown, receiver: object): boolean {
    const oldValue = (target as any)[key]
    const result = Reflect.set(target, key, value, receiver)

    // Если значение реально изменилось, запускаем trigger
    if (hasChanged(value, oldValue)) {
      trigger(target, TriggerOpTypes.SET, key, value, oldValue)
    }
    return result
  }
}
```

Внутри `trigger` происходит поиск подписчиков и их запуск. Начиная с Vue 3.4+, это делается через обход `Link` узлов графа зависимостей:
```typescript
// packages/reactivity/src/effect.ts
export function trigger(target: object, type: TriggerOpTypes, key?: unknown, newValue?: unknown, oldValue?: unknown, oldTarget?: Map<unknown, unknown> | Set<unknown>) {
  const depsMap = targetMap.get(target)
  if (!depsMap) return // Никто не подписан

  let dep: Dep | undefined = depsMap.get(key)
  if (dep) {
    // В 3.4+ используется система версий и двусвязный список (dep.subs)
    dep.version++ // Увеличиваем версию для оптимизации computed
    triggerEffects(dep, type)
  }
}

export function triggerEffects(dep: Dep, debuggerEventExtraInfo?: DebuggerEventExtraInfo) {
  // Обход двусвязного списка эффектов, подписанных на эту зависимость
  for (let link = dep.subs; link; link = link.nextSub) {
    const effect = link.effect
    // Помечаем эффект как грязный и планируем его выполнение
    if (effect.scheduler) {
      effect.scheduler() // Для компонентов это вызовет queueJob()
    } else {
      effect.run()
    }
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Двусвязные списки вместо массивов/Set (Vue 3.4+):** Ранее каждая `Dep` содержала `Set` подписчиков. При частых перерисовках (например, `v-for`) создание и очистка множества `Set` перегружала GC. Использование выделенных узлов (`Link`), связывающих `Dep` и `Effect`, позволяет переиспользовать объекты памяти, избегая постоянных аллокаций.
- **Битовые маски (Bitwise operations):** Для отслеживания глубины вызовов эффектов и статуса трекинга (чтобы не зациклить `track` внутри `trigger`) используются битовые флаги (например, `trackOpBit = 1 << trackDepth`). Это дает O(1) проверку статуса без выделения массивов под стек.
- **Глобальная версия (Global Versioning):** Введено в 3.4+. Каждый раз, когда мутирует *любая* реактивная переменная, инкрементируется глобальный счетчик. При чтении `computed` мы просто сравниваем глобальную версию с сохраненной. Если они равны, даже не нужно обходить граф зависимостей — гарантированно ничего не изменилось.
