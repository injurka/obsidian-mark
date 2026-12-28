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

# Array Instrumentations (Инструментирование массивов)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · arrayInstrumentations.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/arrayInstrumentations.ts). Примеры показывают поведение этой версии.

## 1. Почему поиск находит исходный объект

```ts
import { reactive, toRaw } from 'vue'
const item = { id: 1 }
const items = reactive([item])
console.log(items[0] === item)        // false
console.log(toRaw(items[0]) === item) // true
console.log(items.includes(items[0])) // true
console.log(items.includes(item))     // true
```

В Vue 3.5.47 обработчик `get` для реактивного массива подставляет специализированные функции из `arrayInstrumentations`. При вызове `includes`, `indexOf` или `lastIndexOf` выполняется `searchProxy`. Он регистрирует чтение по ключу `ARRAY_ITERATE_KEY`. Благодаря этой зависимости обновление элемента может повторно запустить наблюдающий эффект.

## 2. Поиск по идентичности

Схема: первый поиск идёт по исходному массиву. Повторный поиск нужен только при промахе с прокси.

```mermaid
flowchart TD
  A["includes, indexOf, lastIndexOf"] --> B["toRaw массива · track ITERATE"]
  B --> C["Поиск с исходным аргументом"]
  C --> D{"Промах и аргумент — прокси?"}
  D -->|Да| E["Повтор после toRaw первого аргумента"]
  D -->|Нет| R["Вернуть результат"]
  E --> R
```

Ключ поиска остаётся ссылкой на объект. Новый литерал `{ id: 1 }` не совпадёт с существующим элементом. Для сравнения по идентификатору подойдёт `items.some(x => x.id === 1)`.

## 3. Мутации и границы подписки

Для `push`, `pop`, `shift`, `unshift` и `splice` используется `noTracking`. Внутреннее чтение длины при мутации не должно превращать вызывающий эффект в подписчика на эту длину. Схематически путь выглядит так.

```ts
pauseTracking()
startBatch()
const result = toRaw(self)[method].apply(self, args)
endBatch()
resetTracking()
return result
```

Метод получен от исходного массива, а `this` указывает на прокси. Записи по-прежнему проходят через его ловушки. Группировка уведомлений и пауза сбора зависимостей служат разным целям. Явное чтение `items.length` в эффекте до вызова `push` по-прежнему создаст зависимость.

Прямое присваивание `items.length = 0` проходит через обработчик записи. При сокращении длины обновляются и наблюдатели удалённых индексов.

## Источники

[Vue 3.5.47 · arrayInstrumentations.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/arrayInstrumentations.ts) · [[base handlers]] · [[Reactivity in Depth]]
