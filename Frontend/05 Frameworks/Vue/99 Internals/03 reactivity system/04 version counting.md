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

# Три разных счётчика в графе зависимостей

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · dep.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts). Примеры показывают поведение этой версии.

## Изменение входа и изменение результата

Пусть признак скидки зависит от суммы заказа. Увеличение цены на один рубль может оставить этот признак прежним. Чтобы понять, почему пересчёт условия не всегда обновляет компонент, раздели версии источника, связи и результата.

```js
import { ref, computed, watchSyncEffect } from 'vue'

const price = ref(4900)
let calculations = 0
const discount = computed(() => {
  calculations++
  return price.value >= 5000
})
const seen = []
const stop = watchSyncEffect(() => { seen.push(discount.value) })
price.value = 4901
price.value = 4901
price.value = 5000
stop()
console.log(calculations, seen)
```

Получится `3, [false, true]`. Повторная запись 4901 отсеяна сеттером обычного `ref`. Изменение 4900 → 4901 потребовало вычисления, но само логическое значение осталось прежним.

## Что с чем сравнивают

Схема показывает изменение цены и проверка версии вычисляемого результата.

```mermaid
flowchart TD
  A["Изменилось значение price"] --> B["Dep.trigger увеличивает локальную и глобальную версии"]
  B --> C["computed получает уведомление"]
  C --> D["refreshComputed проверяет входы"]
  D --> E{"Результат изменился?"}
  E -->|Да| F["Увеличить версию dep результата"]
  E -->|Нет| G["Оставить версию результата"]
  F --> H["Читатель видит новую версию"]
  G --> I["Читатель может пропустить запуск"]
```

- `Dep.version` — локальный номер изменения конкретной зависимости. `Dep.trigger` выполняет `this.version++` и отдельно `globalVersion++`. Одна операция над коллекцией способна затронуть несколько зависимостей.
- `Link.version` — версия, уже учтённая этим читателем. Несовпадение с `link.dep.version` означает, что связь требует обновления. Во время сбора зависимостей −1 временно обозначает ещё не прочитанную связь.
- `globalVersion` помогает быстро пропустить повторные проверки. `computed.globalVersion` хранит последний рассмотренный глобальный номер. Несовпадение возможно из-за изменения совершенно другого объекта.

## Почему счётчик результата отдельный

У `computed` есть собственный `dep`. При первом вычислении, даже если результат равен `undefined`, его версия выходит из нуля. Последующие успешные вычисления увеличивают её при изменении результата. При исключении версия тоже увеличивается, затем ошибка пробрасывается дальше. Увеличение версии результата в `refreshComputed` само по себе не эквивалентно вызову `Dep.trigger`.

Изменение версии и постановка задачи в очередь — разные события. Две записи подряд могут увеличить версии дважды и всё же привести к одному рендеру.

[[05 dirty levels]] · [[computed in vue 3.4]] · [[job queue microtasks]]

## Ссылки на исходный код

- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
- [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts)
