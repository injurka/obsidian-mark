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

# Где ref и reactive хранят зависимости

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · ref.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts). Примеры показывают поведение этой версии.

## Одинаковое чтение в шаблоне, разные операции в ядре

```js
import { ref, shallowRef, reactive, watchSyncEffect, triggerRef } from 'vue'

const quantity = ref(1)
const item = reactive({ quantity })
const list = reactive([quantity])
const extra = shallowRef({ count: 0 })
const stop = watchSyncEffect(() => {
  console.log(item.quantity, list[0].value, extra.value.count)
})
item.quantity = 2
extra.value.count++
triggerRef(extra)
stop()
```

В консоли `1 1 0`, затем `2 2 0` и `2 2 1`. Свойство обычного глубокого `reactive` разворачивает вложенный ref. Целочисленный индекс массива оставляет сам ref. Поэтому запись `item.quantity = 2` меняет исходный `quantity.value`, и массив видит то же число.

## Два пути к Dep

Схема показывает прямое чтение ref и доступ через свойство прокси.

```mermaid
flowchart TD
  A["Чтение quantity.value"] --> B["RefImpl.dep.track"]
  C["Чтение item.quantity"] --> D["get прокси регистрирует ключ quantity"]
  D --> E["targetMap для сырого item"]
  E --> F["Dep свойства"]
  D --> G["Разворачивание ref через value"]
  G --> B
  B --> H["Связи с текущим подписчиком"]
  F --> H
```

У обычного `RefImpl` поле `dep` создаётся прямо в экземпляре. Для свойства прокси запись находится по паре «исходный объект, ключ». В примере эффект подписан и на саму ячейку, и на свойство, в котором она лежит. Замена `item.quantity` на новый ref может изменить эту связь, тогда как массив по-прежнему хранит прежний ref.

## Что сравнивается при записи

В `RefImpl` поле `_rawValue` нужно для сравнения, а `_value` возвращается читателю. Для обычного изменяемого объекта глубокий ref использует `toRaw` при сравнении и `toReactive` для доступного значения. В режиме `shallowRef`, а также при присваивании shallow- или readonly-значения, сеттер сохраняет переданный объект напрямую.

Если `hasChanged` вернул истину, обновляются оба поля и вызывается `this.dep.trigger()`. Непосредственное изменение поля простого объекта внутри `shallowRef` проходит мимо этого сеттера. В примере `triggerRef(extra)` явно уведомляет подписчиков. Альтернативный вариант — заменить весь объект через `extra.value = { count: 1 }`.

[[base handlers]] · [[custom ref]] · [[02 dependency tracking v3.4+]]

## Ссылки на исходный код

- [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts)
- [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts)
- [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
