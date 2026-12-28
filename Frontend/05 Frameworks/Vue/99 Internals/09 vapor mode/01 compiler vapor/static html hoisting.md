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

# Статический HTML и повторное создание узлов

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · template.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/template.ts).

Одинаковая разметка двух строк не даёт права вставить один и тот же узел в два места. Повторный `append` перенесёт существующий объект. Вынос фабрики за пределы функции компонента позволяет разделить описание формы между экземплярами и сохранить разные узлы.

Схема перехода от «Строка HTML» к «Новый экземпляр».

```mermaid
flowchart LR
  A["Строка HTML"] --> B["Фабрика template"] --> C["Первый экземпляр"] --> D["Основа для клонирования"] --> E["Новый экземпляр"]
```

```js
const pattern = document.createElement('template')
pattern.innerHTML = '<strong>Цена</strong>'
const a = pattern.content.firstElementChild.cloneNode(true)
const b = pattern.content.firstElementChild.cloneNode(true)
a.textContent = '4 900 ₽'
console.log(a === b, b.textContent) // false, Цена
```

Это аналогия на DOM API. Реальный `template` в рантайме принимает HTML, флаги и при необходимости пространство имён. Замыкание хранит подготовленный узел. Путь гидратации умеет подхватить существующую разметку. Важные детали при чтении реализации — отложенный разбор, корневые атрибуты, scoped-идентификаторы и выбор клонируемой основы.

Сравните `<h1>Каталог</h1>` с `<h1>{{ title }}</h1>`. Для первого примера компилятор этой версии создаёт статическую фабрику без `renderEffect`. Для второго дополнительно нужна запись текста при изменении `title`. Само клонирование по-прежнему создаёт реальные узлы, поэтому большой статический список имеет стоимость монтирования.

## Ссылки на исходный код

- [`packages/compiler-vapor/src/generators/template.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/template.ts)
- [`packages/runtime-vapor/src/dom/template.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/template.ts)
- [`packages/runtime-vapor/src/dom/node.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/node.ts)

## Связанное

[[compile template to dom ops]] · [[04 vapor ssr]]
