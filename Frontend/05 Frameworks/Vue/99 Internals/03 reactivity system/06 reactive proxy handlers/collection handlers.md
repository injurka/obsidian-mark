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

# Как Map и Set отслеживают изменения

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · collectionHandlers.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/collectionHandlers.ts). Примеры показывают поведение этой версии.

## Замена значения и добавление ключа

```js
import { reactive, watchSyncEffect } from 'vue'

const stock = reactive(new Map([['42', 1]]))
const runs = { keys: 0, values: 0, item: 0 }
const stops = [
  watchSyncEffect(() => { Array.from(stock.keys()); runs.keys++ }),
  watchSyncEffect(() => { Array.from(stock.values()); runs.values++ }),
  watchSyncEffect(() => { stock.get('42'); runs.item++ })
]
stock.set('42', 2)
stock.set('43', 1)
stock.set('43', 1)
console.log(runs)
stops.forEach(stop => stop())
```

С учётом первых запусков получается `{ keys: 2, values: 3, item: 2 }`. Изменение остатка рюкзака не меняет список ключей. Добавление сумки не меняет значение по ключу рюкзака. Повторная запись единицы для сумки не вызывает уведомления.

## Почему выделены разные зависимости

Схема показывает выбор зависимостей при записи в Map.

```mermaid
flowchart TD
  A["Map.set через обёртку Vue"] --> B["Найти ключ и сохранить старое значение"]
  B --> C["Выполнить запись на исходной Map"]
  C --> D{"Как изменилась коллекция?"}
  D -->|ADD| E["Ключ, ITERATE_KEY и MAP_KEY_ITERATE_KEY"]
  D -->|SET| F["Ключ и ITERATE_KEY"]
  D -->|Без изменения| G["Вернуть наблюдаемую Map"]
  E --> G
  F --> G
```

Нативные методы коллекций ожидают подходящий объект-получатель с внутренними слотами. Ловушка `get` выдаёт специализированные методы. Они вызывают нужные операции на исходной коллекции и отдельно управляют подписками.

Для `Map.keys()` используется `MAP_KEY_ITERATE_KEY`, для значений, пар и `forEach` — `ITERATE_KEY`. Чтение `size` у изменяемой коллекции тоже подписывается на `ITERATE_KEY`. Поэтому прямой наблюдающий эффект, читающий только размер, может сработать при замене существующего значения без изменения размера. У `watch(() => stock.size, cb)` есть ещё сравнение результата перед вызовом callback.

## Идентичность ключей

У `get` и `has` учитываются переданный ключ и его сырая форма, когда они различаются. При возврате объектов режим обёртки зависит от `shallow` и `readonly`. Не смешивай вручную исходные и проксированные ключи при прямой записи в сырую коллекцию.

У `Set` нет отдельной операции замены значения по ключу. У `WeakMap` и `WeakSet` отсутствуют перебор, размер и `clear`. Обработчики предоставляют только методы, существующие на целевой коллекции.

[[base handlers]] · [[04 version counting]] · [[deep traversal perf]]

## Ссылки на исходный код

- [`packages/reactivity/src/collectionHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/collectionHandlers.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts)
