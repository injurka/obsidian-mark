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

# Прямое обновление текста, значения и класса

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · prop.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/prop.ts).

Когда меняется цена в подписи, обновляется текстовый узел. При редактировании цены в поле меняется живое свойство контрола. Одинаковая строка на экране может быть результатом разных операций.

Схема перехода от «Изменение данных» к «Свойство или узел DOM».

```mermaid
flowchart LR
  A["Изменение данных"] --> B["Чтение выражения"] --> C["Выбор операции"] --> D["Свойство или узел DOM"]
```

```html
<input :value="price" :class="tone">
```

В проверенном результате одного `compileTemplate` на этот ввод есть `setClass` и `setValue` в одном эффекте. Для `<strong>{{ price }}</strong>` выбран `setText` с текстовым узлом. Внутри рантайма есть и отдельный `setElementText`, работающий с содержимым элемента. Подстановка одного вместо другого может уничтожить вложенную разметку.

## Почему нельзя всюду вызывать setAttribute

```js
const input = document.createElement('input')
input.setAttribute('value', '4900')
input.value = '4500'
console.log(input.getAttribute('value'), input.value) // 4900 4500
```

Пользователь видит текущее значение свойства. Для ошибки «в инспекторе старая цена» сначала сравните поле в Elements, свойство в консоли и значение модели. Затем проверьте, какой помощник выбрал компилятор. У `select` и `option` дополнительно важен порядок появления элементов.

## Ссылки на исходный код

- [`packages/runtime-vapor/src/dom/prop.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/prop.ts)
- [`packages/runtime-vapor/src/dom/node.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/node.ts)
- [`packages/compiler-vapor/src/generators/prop.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/prop.ts)

## Связанное

[[reactivity bindings no vdom]]
