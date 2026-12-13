---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Pre-flush vs Post-flush

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Здесь — устройство исходников и ссылки на код.


## Концепция и Архитектура (Mental Model)

- **Порядок `flushJobs`:** проход по render-queue (pre-задачи снимаются `flushPreFlushCbs` по ходу) → `flushPostFlushCbs()`. Pre-колбэк может добавить в основную очередь новые job'ы, поэтому очередь дочитывается до конца, а `flushIndex` при снятии pre-задачи откатывается.
- **Pre-задачи лежат в основной `queue` с флагом `PRE`** и снимаются оттуда через `splice` в `flushPreFlushCbs`; `findInsertionIndex` ставит pre-watcher непосредственно перед update-job'ом своего компонента (одинаковый `id`), поэтому watcher отменяется вместе с компонентом.
- **Post-очередь — два массива** (`pendingPostFlushCbs` → `activePostFlushCbs`) плюс дедупликация через `Set` и `activePostFlushCbs` как признак вложенного флаша; хуки попадают туда только после того, как DOM обновлён.
- **`queuePostRenderEffect(fn, suspense)`** — единственный путь для `mounted`, `updated`, `activated` и `watchPostEffect`.
- **`flush: 'pre'` — дефолт для `watch`/`watchEffect`:** мутация стейта в pre-колбэке ещё успевает попасть в тот же рендер-тик и не вызывает лишнего цикла.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Event Loop: flushJobs] --> B[1. flushPreFlushCbs]
    
    B --> C["Выполнение Watchers (flush: 'pre')"]
    C --> D[Возможные мутации стейта внутри watcher]
    D --> E["Добавление задач в основную очередь (queue)"]
    
    E --> F[2. Render Queue Iteration]
    F --> G["Сортировка queue (по ID)"]
    G --> H["Вызов renderEffects (Обновление DOM)"]
    
    H --> I[3. flushPostFlushCbs]
    I --> J[Вызов onMounted, onUpdated]
    J --> K["Вызов Watchers (flush: 'post')"]
    K --> L["Доступ к готовому DOM ($el, refs)"]
```

## Ссылки на исходный код (Source Code References)
- **Планировщик:** `packages/runtime-core/src/scheduler.ts` (`flushPreFlushCbs`, `flushPostFlushCbs`, `queuePostRenderEffect`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Управление Post и Pre очередями реализуется через отдельные массивы. Внутри функции `flushJobs` вызовы строго упорядочены.

```typescript
// packages/runtime-core/src/scheduler.ts

// Отдельные массивы для разных фаз
const pendingPreFlushCbs: SchedulerJob[] = []
let activePreFlushCbs: SchedulerJob[] | null = null

const pendingPostFlushCbs: SchedulerJob[] = []
let activePostFlushCbs: SchedulerJob[] | null = null

export function queuePreFlushCb(cb: SchedulerJob) {
  queueCb(cb, activePreFlushCbs, pendingPreFlushCbs, preFlushIndex)
}

export function queuePostFlushCb(cb: SchedulerJobs) {
  queueCb(cb, activePostFlushCbs, pendingPostFlushCbs, postFlushIndex)
}

function flushJobs(seen?: CountMap) {
  isFlushPending = false
  isFlushing = true

  // --- ФАЗА 1: PRE-FLUSH ---
  // Запускается ДО основной очереди. Это нужно, чтобы Watchers могли
  // затриггерить дополнительные эффекты до рендеринга.
  flushPreFlushCbs(seen)

  // --- ФАЗА 2: RENDER ---
  queue.sort(comparator)
  for (flushIndex = 0; flushIndex < queue.length; flushIndex++) {
    const job = queue[flushIndex]
    if (job) job() // Рендеринг и патч DOM
  }

  // --- ФАЗА 3: POST-FLUSH ---
  // Запускается ПОСЛЕ того, как вся Render Queue опустела
  flushPostFlushCbs(seen)
  
  isFlushing = false
}

export function flushPostFlushCbs(seen?: CountMap) {
  if (pendingPostFlushCbs.length) {
    // Дедупликация (удаление повторяющихся callback'ов, например, вызовы одного и того же хука)
    const deduped = [...new Set(pendingPostFlushCbs)]
    pendingPostFlushCbs.length = 0

    // Если Post-flush уже выполняется, добавляем в конец активного массива
    if (activePostFlushCbs) {
      activePostFlushCbs.push(...deduped)
      return
    }

    activePostFlushCbs = deduped
    
    // Сортировка Post-хуков по ID компонента.
    // Важно: в отличие от Render фазы (где порядок Родитель -> Ребенок),
    // хуки onMounted/onUpdated ДОЛЖНЫ выполняться от Ребенка к Родителю (Дети монтируются первыми)!
    activePostFlushCbs.sort((a, b) => getId(a) - getId(b))

    for (postFlushIndex = 0; postFlushIndex < activePostFlushCbs.length; postFlushIndex++) {
      activePostFlushCbs[postFlushIndex]()
    }
    
    activePostFlushCbs = null
    postFlushIndex = 0
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Post-flush Сортировка (Bottom-Up):** Обратите внимание на сортировку в `flushPostFlushCbs`. Во время рендера (Render phase), сортировка гарантирует, что компонент обновится *до* своих детей (чтобы не было лишних перерендеров детей, если их пропсы изменятся родителем). Однако `onMounted` и `onUpdated` хуки должны вызываться *снизу-вверх*. Вы не можете сказать, что Родитель "смонтирован", если его Дети еще не смонтированы!
- **Мутации DOM внутри Post-flush:** Если внутри `onUpdated` или `watchPostEffect` вы снова измените реактивный стейт `count.value++`, планировщик (через `queueJob`) снова запустит весь цикл (Event Loop microtask). Это может привести к бесконечному циклу обновлений.
- **Очереди внутри очередей:** Вызов функции `flushPreFlushCbs()` может добавить новые задачи в основную `queue` рендеринга. Именно поэтому она вызывается *перед* сортировкой и выполнением основной очереди.
