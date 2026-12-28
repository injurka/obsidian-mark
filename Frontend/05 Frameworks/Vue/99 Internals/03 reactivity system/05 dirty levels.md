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

# Как Vue решает, нужно ли повторять эффект

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · effect.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts). Примеры показывают поведение этой версии.

## Уведомление ещё не означает рендер

От суммы заказа зависит надпись «Доставка бесплатная». Изменение суммы уведомляет о возможном изменении этой надписи. Когда доходит очередь задачи компонента, `effect.runIfDirty()` проверяет, появился ли новый результат среди прочитанных зависимостей.

Термин `DirtyLevels` встречается в коде Vue 3.4. В 3.5.47 у `ReactiveEffect` используются `EffectFlags` и сравнение версий. Поле `_dirty` в конце `isDirty` оставлено для совместимости с внешним кодом. Оно не описывает основной алгоритм.

## Порядок проверок для одной связи

Схема показывает порядок проверок в isDirty с учётом ленивого computed.

```mermaid
flowchart TD
  A["Следующая связь Link"] --> B{"Локальная версия отличается?"}
  B -->|Да| C["Эффект требует запуска"]
  B -->|Нет| D{"Источник computed?"}
  D -->|Да| E["refreshComputed для источника"]
  E --> F{"Версия теперь отличается?"}
  F -->|Да| C
  F -->|Нет| G["Проверить оставшиеся связи"]
  D -->|Нет| G
  G --> H{"Остались связи?"}
  H -->|Да| A
  H -->|Нет| I["Проверка совместимости и выход"]
```

Важно не переставить ветви. Когда версия результата ещё не выросла, ленивому `computed` может понадобиться проверка собственных входов. В цепочке вычисляемых значений возможен вложенный вызов `refreshComputed`.

## Что делают флаги

| Флаг | Где применяется |
| --- | --- |
| `ACTIVE` | Действующий эффект может быть вызван после обработки уведомлений |
| `RUNNING` и `ALLOW_RECURSE` | Защита от повторного запуска выполняемого эффекта и допустимые исключения |
| `NOTIFIED` | Подписчик уже учтён в текущей группе синхронных уведомлений |
| `TRACKING` и `DIRTY` | У активно отслеживаемого вычисляемого значения можно быстро определить необходимость проверки |
| `EVALUATED` | У вычисляемого значения уже был сохранён результат |
| `PAUSED` | Запуск приостановленного эффекта откладывается до возобновления |

`ReactiveEffect.notify()` передаёт эффект в `batch`. После выхода из внешнего `endBatch` активный эффект получает `trigger()`, который учитывает паузу, пользовательский планировщик и `runIfDirty`. Отдельный флаг `SchedulerJobFlags.QUEUED` относится уже к задачам `runtime-core`.

## Проверка стабильного результата

```js
import { ref, computed, watchSyncEffect } from 'vue'

const sum = ref(5000)
const free = computed(() => sum.value >= 5000)
let renders = 0
const stop = watchSyncEffect(() => {
  void free.value
  renders++
})
sum.value = 6000
console.log(renders)
stop()
```

Счётчик останется равен 1. Если добавить `void sum.value` внутрь наблюдателя, прямая зависимость от суммы потребует второго запуска. Этот пример считает запуски наблюдателя, фактическое обновление DOM разобрано отдельно в [[render effect setup]].

[[04 version counting]] · [[lazy evaluation caching]] · [[recursive updates guard]]

## Ссылки на исходный код

- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
