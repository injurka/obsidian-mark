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

# Зачем планировщик считает повторные запуски

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · scheduler.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts). Примеры показывают поведение этой версии.

## Повтор без бесконечного цикла

Наблюдатель количества ограничивает слишком большое значение доступным остатком. Корректирующая запись вызывает наблюдателя повторно. Во второй раз значение уже допустимо и новых записей нет.

```js
import { ref, watch, nextTick } from 'vue'

const count = ref(1)
const values = []
const stop = watch(count, n => {
  values.push(n)
  const limited = Math.min(5, Math.max(1, n))
  if (limited !== n) count.value = limited
})
count.value = 8
await nextTick()
console.log(values, count.value)
stop()
```

Ожидается `[8, 5]` и итоговое значение 5. В реальной форме часто проще нормализовать число в обработчике ввода до записи в состояние. Пример показывает, почему запретить любой повтор задачи было бы слишком жёстко.

## Два разных разрешения рекурсии

Схема показывает повторная постановка задачи с разрешённой рекурсией.

```mermaid
flowchart TD
  A["Задача watch в очереди"] --> B{"В DEV превышен лимит этой функции?"}
  B -->|Да| C["handleError и пропуск задачи"]
  B -->|Нет| D["Для ALLOW_RECURSE снять QUEUED до вызова"]
  D --> E["Выполнить callback"]
  E --> F{"Нужна корректирующая запись?"}
  F -->|Да| A
  F -->|Нет| G["Состояние стабильно"]
```

`EffectFlags.ALLOW_RECURSE` относится к уведомлению работающего эффекта в `reactivity`. Отдельный `SchedulerJobFlags.ALLOW_RECURSE` определяет момент снятия `QUEUED` у функции в планировщике. В `apiWatch` этот второй флаг получают задачи наблюдателей с callback. У `watchEffect` нет отдельного callback, поэтому перенос логики между этими API меняет условия повторного запуска.

## Что считает защита

В сборке разработки `checkRecursiveUpdates` хранит `Map<SchedulerJob, number>`. Ключ — сама функция задачи. Две функции одного компонента могут иметь одинаковый `id` и независимые счётчики. Карта передаётся по связанным проходам очереди.

В версии 3.5.47 проверка `count > RECURSION_LIMIT` с константой 100 происходит **до** увеличения счётчика. Точный порог — деталь диагностики. При превышении информация о компоненте извлекается через `fn.i`, ошибка передаётся в `handleError`. В production полагаться на эту проверку нельзя. Синхронный наблюдатель обходит очередь и не получает такой же защиты от переполнения стека.

При диагностике запиши для каждого запуска вход, вычисленный результат и место следующей записи. Если цикл пересекает две подписки или хук обновления, отдельная проверка каждого обработчика может не показать замкнутую цепочку.

[[pre flush vs post flush]] · [[job queue microtasks]] · [[watch api scheduler]]

## Ссылки на исходный код

- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
- [`packages/runtime-core/src/apiWatch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts)
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
