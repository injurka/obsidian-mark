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

# Почему Vue переносит обновление в микрозадачу

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · scheduler.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts). Примеры показывают поведение этой версии.

## Несколько записей, одна задача

```js
import { ref, watch, nextTick } from 'vue'

const quantity = ref(1)
const log = []
const stop = watch(quantity, n => log.push('watch ' + n))
nextTick(() => log.push('ранний nextTick'))
quantity.value = 2
quantity.value = 3
log.push('синхронно ' + quantity.value)
await nextTick()
log.push('после очереди')
console.log(log)
stop()
```

Сначала в журнал попадает «синхронно 3», затем «ранний nextTick», «watch 3» и «после очереди». Первый `nextTick` вызван до изменения состояния, когда ожидающей обработки ещё нет. Обратный вызов привязывается к уже выполненному промису. Чтобы дождаться конкретного обновления DOM, вызывай `nextTick` **после** соответствующей записи.

## Как задача попадает в очередь

Схема показывает объединение задач в проходе планировщика.

```mermaid
flowchart TD
  A["effect.scheduler вызывает queueJob"] --> B{"Есть флаг QUEUED?"}
  B -->|Да| Z["Оставить уже ожидающую задачу"]
  B -->|Нет| C["Добавить в конец или вставить по id"]
  C --> D["Установить QUEUED"]
  D --> E{"Уже есть currentFlushPromise?"}
  E -->|Да| F["Использовать запланированный проход"]
  E -->|Нет| G["resolvedPromise.then с flushJobs"]
  G --> H["Основная очередь"]
  H --> I["Обработка post-задач"]
  I --> J{"Появилась новая работа?"}
  J -->|Да| H
  J -->|Нет| K["Завершить проход"]
```

Основная `queue` — массив функций с полями. Дубликат проверяется по `job.flags & SchedulerJobFlags.QUEUED`. Числовой `id` нужен для порядка. Две разные функции с одним идентификатором могут стоять рядом, например наблюдатель `PRE` и задача обновления его компонента.

## Как поддерживается порядок

Когда новая обычная задача подходит по номеру после последней, достаточно `push`. В остальных случаях `findInsertionIndex` двоичным поиском находит позицию в ещё не выполненной части массива, затем `splice` сдвигает элементы. Быстрый поиск позиции сам по себе не делает вставку в середину массива постоянной по времени.

У родителя обычно меньший `uid`. Если во время его обновления дочерний компонент удалён, ещё не выполненная задача ребёнка с `DISPOSED` будет пропущена. При `ALLOW_RECURSE` флаг ожидания снимается до вызова задачи, в обычном случае — после.

`flushJobs` в `finally` очищает оставшиеся флаги, сбрасывает индекс, обрабатывает post-колбэки и обнуляет `currentFlushPromise`. Если добавилась работа, выполняется продолжение обработки. `nextTick` ждет очередь Vue, но не гарантирует завершения сетевого запроса или показа нового кадра браузером.

[[pre flush vs post flush]] · [[recursive updates guard]] · [[render effect setup]]

## Ссылки на исходный код

- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
