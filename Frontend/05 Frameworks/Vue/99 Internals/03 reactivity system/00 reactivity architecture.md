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

# Архитектура Реактивности (Reactivity Architecture)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **Три сущности графа:** `Dep` (свойство), `Subscriber`/`ReactiveEffect` (читатель), `Link` (узел связи); сами deps хранятся в `targetMap: WeakMap<object, Map<key, Dep>>`.
- **`activeSub`** — глобальная переменная, указывающая на выполняющийся эффект; её выставляет `effect.run()` (с восстановлением предыдущего значения в `finally`).
- **`track()`** берёт `activeSub` и цепляет `Link` одновременно в `dep.subs` и `sub.deps`; без `activeSub` чтение ничего не подписывает.
- **`trigger()`** увеличивает `dep.version` и идёт по `dep.subs`, поднимая `sub.dirtyLevel`; когда именно перезапускать эффект — решает `scheduler` из `runtime-core`, а не `reactivity`.
- **Инвариант:** за один прогон эффекта набор `Link` пересобирается — не подтверждённые связи открепляются (prune), иначе `v-if`-ветки оставляли бы зомби-подписки.
- **`WeakMap` для `targetMap`:** после удаления реактивного объекта его `depsMap` собирается GC без ручной очистки; сам модуль синхронный — очередей и микротасков внутри нет.

## 2. Визуализация (Mermaid)

```mermaid
flowchart TD
    subgraph Data
        A[Объект] -->|reactive| B[Proxy]
    end
    
    subgraph Read / Track
        B -->|get trap| C[track]
        C --> D[Dep - Узел зависимости]
    end

    subgraph Effect
        E[ActiveEffect] -.->|Читает| B
        D -->|Подписка| E
    end

    subgraph Write / Trigger
        B -->|set trap| F[trigger]
        F --> D
        D -->|Уведомляет| E
        E -->|Постановка в очередь| G[Scheduler]
        G -->|Re-run| E
    end
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/reactive.ts` — Точка входа для создания реактивных объектов.
- `packages/reactivity/src/effect.ts` — Класс `ReactiveEffect` и функции трекинга/триггеринга.
- `packages/reactivity/src/dep.ts` — Структура `Dep` (зависимости).
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

На уровне ядра концепция сводится к глобальной переменной `activeSub` (ранее `activeEffect`), которая указывает на выполняющийся в данный момент эффект.

```typescript
// Упрощенная модель из packages/reactivity/src/effect.ts
export let activeSub: Subscriber | undefined

export class ReactiveEffect<T = any> implements Subscriber {
  // Связи с зависимостями (в 3.4+ это двусвязный список, см. след. разделы)
  deps?: Link = undefined
  
  constructor(public fn: () => T) {}

  run() {
    const prevSub = activeSub
    activeSub = this // Устанавливаем себя глобально
    try {
      return this.fn() // При выполнении триггерятся get-ловушки Proxy
    } finally {
      activeSub = prevSub // Восстанавливаем предыдущий
    }
  }
}

// При чтении (get)
export function track(target: object, type: TrackOpTypes, key: unknown) {
  if (activeSub) {
    let depsMap = targetMap.get(target)
    let dep = depsMap.get(key)
    // Связываем activeSub и dep (создаем Link)
    dep.track() 
  }
}

// При записи (set)
export function trigger(target: object, type: TriggerOpTypes, key: unknown) {
  const depsMap = targetMap.get(target)
  const dep = depsMap.get(key)
  if (dep) {
    dep.trigger() // Оповещаем все эффекты (вызываем effect.trigger())
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Динамический сбор зависимостей:** Зависимости собираются заново при **каждом** запуске эффекта. Это нужно для корректной работы условного рендеринга (`v-if`). Если ветка меняется, старые зависимости должны быть отброшены (Clean-up), иначе будут утечки памяти и ложные срабатывания (zombie effects).
- **Размер `targetMap`:** Это `WeakMap<any, KeyToDepMap>`. Использование `WeakMap` гарантирует, что как только реактивный объект удаляется, сборщик мусора (GC) автоматически очищает все связанные с ним `depsMap`, предотвращая утечки.
- **Batched Updates:** Сам модуль reactivity синхронен. Асинхронность и батчинг (объединение изменений) добавляет `scheduler`, который живёт в `runtime-core`. Эффекты реактивности просто говорят "я грязный" (dirty), а шедулер решает, *когда* именно перерисовать компонент.
