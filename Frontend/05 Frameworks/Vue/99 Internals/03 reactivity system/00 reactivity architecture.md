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

# Архитектура реактивности и путь одного изменения

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · reactive.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts). Примеры показывают поведение этой версии.

## Почему две записи дают один вывод

```js
import { reactive, computed, watchEffect, nextTick } from 'vue'

const product = reactive({ price: 4900, quantity: 1 })
const total = computed(() => product.price * product.quantity)
const stop = watchEffect(() => console.log(total.value))
product.quantity = 2
product.quantity = 3
await nextTick()
stop()
```

Сначала в консоли 4900, затем 14700. Обе записи изменили состояние. Обычный наблюдатель получил одну задачу на повторное выполнение. Значение 9800 было бы доступно при явном чтении `total.value` между присваиваниями.

## Какие объекты связаны

Схема показывает направление уведомлений от полей карточки к задаче наблюдателя.

```mermaid
flowchart LR
  P["Dep цены"] --> C["ComputedRefImpl total"]
  Q["Dep количества"] --> C
  C --> D["Собственный Dep total"]
  D --> E["ReactiveEffect наблюдателя"]
  E --> J["Задача runtime-core"]
```

На схеме стрелки показывают направление уведомлений. Во время чтения подписки собираются в обратной последовательности.

1. `ReactiveEffect.run()` делает наблюдателя текущим `activeSub`. Геттер `total.value` регистрирует эту связь через `this.dep.track()`.
2. Во время вычисления суммы сам `ComputedRefImpl` становится `activeSub`. Чтение двух свойств прокси приводит в `track(target, type, key)`. Для сырого объекта создаётся или находится запись в `targetMap`, для каждого ключа — собственный `Dep`.
3. `Link` хранит связь подписчика с зависимостью. При вложенных вычислениях предыдущий подписчик восстанавливается в `finally`. Для следующего чтения в наблюдателе владельцем снова будет наблюдатель.

## Два механизма объединения

Изменение количества вызывает `Dep.trigger()`. Версия источника растёт, а обход подписчиков помечает вычисляемую сумму для проверки. Уведомление распространяется через её собственный `dep.notify()`. Новая версия суммы появится после вычисления, если результат изменился.

В `reactivity` функции `startBatch` и `endBatch` объединяют уведомления в пределах вложенной синхронной операции. В `runtime-core` функция `queueJob` дополнительно объединяет постановки одной задачи до обработки очереди. Наблюдатель с `flush: 'sync'` в этом примере увидит оба отдельных присваивания.

## Где искать расхождение

Если наблюдатель читает ещё и `product.quantity` напрямую, он получает независимую подписку на это поле. Тогда стабильность результата `computed` сама по себе не защищает от повторного запуска. Проверь каждое чтение в активной ветке. `WeakMap` не удерживает ключ самостоятельно, но долгоживущий обработчик по-прежнему может удерживать исходный объект.

[[02 dependency tracking v3.4+]] · [[04 version counting]] · [[watch api scheduler]] · [[job queue microtasks]]

## Ссылки на исходный код

- [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts)
- [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
