---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-28
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# Сколько привязок приходится на один эффект

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · renderEffect.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/renderEffect.ts).

Два текстовых узла могут читать одну цену в общей функции обновления. И наоборот, у разных строк списка могут быть независимые эффекты. Число тегов в шаблоне плохо предсказывает фактическую работу.

Схема перехода от «Чтение price» к «Две операции записи».

```mermaid
flowchart LR
  A["Чтение price"] --> B["Подписка эффекта"] --> C["Изменение price"] --> D["Две операции записи"]
```

```html
<span>{{ price }}</span><span>{{ price + 1 }}</span>
```

В выводе экспериментального компилятора для этого шаблона с отдельной компиляцией видны два вызова фабрики `t0()` и один вызов `renderEffect`. Внутри него два вызова `setText`. Измените второе выражение на независимое поле и сравните результат компиляции. Разделение на эффекты относится к оптимизациям конкретной версии.

## Обновление списка

У списка с `v-for` есть ещё один вид работы. Добавление строки изменяет набор элементов, а изменение её текста — содержимое существующего узла. Если визуально обновляется чужая строка, проверьте стабильность ключей, положение строки в DOM и зависимость, которую читает эффект. Сравнение снимков до и после сортировки полезнее общего числа вызовов функции.

Когда условная ветвь удаляется, её реактивная работа должна завершиться вместе с областью жизни. Для диагностики проверьте, продолжает ли удалённая ветвь реагировать на изменение данных и кто держит узлы в панели Memory.

## Ссылки на исходный код

- [`packages/runtime-vapor/src/renderEffect.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/renderEffect.ts)
- [`packages/runtime-vapor/src/apiCreateFor.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/apiCreateFor.ts)
- [`packages/runtime-vapor/src/apiCreateIf.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/apiCreateIf.ts)
- [`packages/compiler-vapor/src/generators/block.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/block.ts)

## Связанное

[[effect vs rendereffect]] · [[ir intermediate representation]] · [[dom operations direct]]
