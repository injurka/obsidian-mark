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

# Как глубина watch влияет на подписки

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · watch.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts). Примеры показывают поведение этой версии.

## Замена строки и изменение её поля

```js
import { reactive, watch } from 'vue'

const rows = reactive([{ price: 4900 }])
const hits = [0, 0]
const shallow = watch(rows, () => { hits[0]++ }, { deep: 1, flush: 'sync' })
const nested = watch(rows, () => { hits[1]++ }, { deep: 2, flush: 'sync' })
rows[0].price = 5000
console.log([...hits])
rows[0] = { price: 5100 }
console.log([...hits])
shallow()
nested()
```

После изменения поля результат `[0, 1]`, после замены элемента — `[1, 2]`. Глубина 1 охватывает сам массив, а 2 включает поля его непосредственных объектов. Наблюдение за переданным напрямую реактивным объектом по умолчанию глубокое. Геттер `() => rows` без чтения полей или явного `deep` ведёт себя иначе.

## Как устроен traverse

Схема показывает обход ветки с ограничением глубины.

```mermaid
flowchart TD
  A["traverse значения с остатком глубины"] --> B{"Предел, примитив или SKIP?"}
  B -->|Да| X["Завершить ветку"]
  B -->|Нет| C{"Уже видели с таким же или большим остатком?"}
  C -->|Да| X
  C -->|Нет| D["Запомнить остаток и уменьшить глубину"]
  D --> E["Прочитать содержимое по типу объекта"]
  E --> F["Рекурсивный обход вложенных значений"]
```

В [`packages/reactivity/src/watch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts) параметр `seen` имеет тип `Map<unknown, number>`. Сохраняется наибольшая остаточная глубина для объекта. Это важно, если одна и та же карточка достижима и по длинному пути через категории, и по короткому пути через избранное. Вторая встреча с большим запасом глубины должна открыть ранее недоступные поля. Обычный набор посещённых объектов потерял бы такую возможность.

## Какие чтения выполняются

- Ref раскрывается через `.value`. У `Map` и `Set` обходятся значения. Содержимое ключей объектов `Map` через этот обход не рекурсирует.
- Для обычного объекта читаются перечисляемые строковые поля через `for...in` и собственные перечисляемые символы. `markRaw` останавливает обход ветки.
- В 3.5.47 для изменяемого глубокого реактивного массива регистрируется `ARRAY_ITERATE_KEY`, затем читаются исходные элементы с восстановлением реактивной обёртки при спуске. Для других массивов предусмотрен поиндексный проход.
- При нескольких источниках числовая глубина применяется к каждому источнику. Внутреннему массиву-обёртке добавляется один уровень.

При глубоком изменении `newValue` и `oldValue` могут указывать на один объект. Обход собирает зависимости, копия прежнего дерева не создаётся. Если важна только сумма, явный геттер `() => rows.reduce((sum, row) => sum + row.price, 0)` точнее задаёт необходимые чтения.

[[watch api scheduler]] · [[array instrumentations]] · [[collection handlers]]

## Ссылки на исходный код

- [`packages/reactivity/src/watch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts)
- [`packages/runtime-core/src/apiWatch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts)
