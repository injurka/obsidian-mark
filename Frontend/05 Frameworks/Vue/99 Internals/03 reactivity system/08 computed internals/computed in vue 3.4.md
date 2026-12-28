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

# Стабильность computed с Vue 3.4 и реализация в 3.5

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · computed.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts). Примеры показывают поведение этой версии.

## Когда новый объект мешает пропустить обновление

Вычисляемая скидка остаётся той же при росте суммы с 5100 до 5200. Сравним логическое значение, свежий объект и объект, для которого сохраняется идентичность при одинаковом содержимом.

```js
import { computed, ref, watchSyncEffect } from 'vue'

const sum = ref(5100)
const flag = computed(() => sum.value >= 5000)
const fresh = computed(() => ({ free: sum.value >= 5000 }))
const stable = computed(previous => {
  const free = sum.value >= 5000
  return previous?.free === free ? previous : { free }
})
const runs = [0, 0, 0]
const stops = [flag, fresh, stable].map((source, i) =>
  watchSyncEffect(() => {
    void source.value
    runs[i]++
  })
)
sum.value = 5200
console.log(runs)
stops.forEach(stop => stop())
```

Счётчики покажут `[1, 2, 1]`. Для `fresh` каждый объект обладает новой идентичностью. В `stable` сначала читается зависимость, затем сравнивается готовый результат. Преждевременный возврат старого объекта без чтения необходимых полей может удалить соответствующие подписки.

## Путь уведомления в 3.5.47

Схема показывает уведомление и проверка стабильности результата.

```mermaid
flowchart TD
  A["Изменился sum"] --> B["ComputedRefImpl.notify ставит DIRTY"]
  B --> C["batch для computed и уведомление его dep"]
  C --> D["Потребитель проверяет версию"]
  D --> E["refreshComputed вызывает геттер при необходимости"]
  E --> F{"Изменилась идентичность результата?"}
  F -->|Да| G["Рост dep.version и запуск потребителя"]
  F -->|Нет| H["Сохранение версии и пропуск при отсутствии других причин"]
```

`ComputedRefImpl` сам реализует `Subscriber`. Его поле `effect` ссылается на тот же экземпляр для совместимости. Собственное `dep = new Dep(this)` связывает вычисление с внешними читателями. Исходные зависимости хранятся отдельно в цепочке `deps`.

При уведомлении выставляется `DIRTY`. Если объект ещё не отмечен `NOTIFIED` и не является текущим `activeSub`, `notify()` добавляет его в группу и возвращает `true`. Вызывающий `Dep.notify` распространяет уведомление дальше через `computed.dep.notify()`. Это ещё не доказательство изменения результата.

## Где заканчивается оптимизация

Проверка результата основана на `Object.is`. Глубокое сравнение Vue здесь не выполняет. Возвращать старый объект стоит только при сохранении его семантики. Если одновременно поменять старый объект на месте, потребитель может не заметить важное изменение.

Поведение стабильных вычислений появилось в ветке 3.4. Для анализа кода 3.5 используй `EffectFlags`, `Link` и версии, а не исторические уровни `MaybeDirty`.

[[lazy evaluation caching]] · [[04 version counting]] · [[05 dirty levels]]

## Ссылки на исходный код

- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
