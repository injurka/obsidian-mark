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

# Компиляция шаблона Vapor в операции над DOM

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · compileTemplate.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileTemplate.ts).

Чтобы отличить результат компилятора от схемы в статье, можно напечатать сгенерированный модуль. Для воспроизведения нужен `@vue/compiler-sfc@3.6.0-rc.19`.

Схема перехода от «compileTemplate» к «Фабрика и эффект».

```mermaid
flowchart LR
  A["compileTemplate"] --> B["compiler-vapor"] --> C["Генерация модуля"] --> D["Фабрика и эффект"]
```

```js
import { compileTemplate } from '@vue/compiler-sfc'
const result = compileTemplate({
  source: '<article class="card"><strong>{{ price }}</strong></article>',
  filename: 'Price.vue',
  id: 'price',
  vapor: true
})
if (result.errors.length) throw result.errors[0]
console.log(result.code)
```

## Что видно в этом выводе

1. На уровне модуля создаётся фабрика `_template` со статической частью `article` и `strong`.
2. Внутри экспортированной `render` вызов фабрики создаёт корень, `_child` выбирает вложенный элемент, `_txt` получает адрес текста.
3. Эффект читает `_ctx.price`, преобразует значение через `_toDisplayString` и обновляет текст.
4. Функция возвращает корневой узел. Здесь имя `render` не означает, что при каждом изменении цены функция строит новое VNode-дерево.

В [[00 vapor architecture]] тот же механизм показан внутри скомпилированного `setup`. Разница в том, что здесь компилируется только шаблон, а там — целый SFC со встроенным шаблоном, где известен источник пропса. Названия временных переменных зависят от структуры шаблона.

## Ссылки на исходный код

- [`packages/compiler-sfc/src/compileTemplate.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileTemplate.ts)
- [`packages/compiler-vapor/src/compile.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/compile.ts)
- [`packages/compiler-vapor/src/generate.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generate.ts)
- [`packages/compiler-vapor/src/generators/text.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/text.ts)

## Связанное

[[ir intermediate representation]] · [[static html hoisting]] · [[reactivity bindings no vdom]]
