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

# Когда Vapor делегирует событие

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · vOn.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/transforms/vOn.ts).

В этой версии обычный `@click` и `@click.delegate` дают разные результаты. Это можно проверить на одной кнопке без списков и дополнительных модификаторов.

Схема перехода от «Директива v-on» к «Прямой или делегированный обработчик».

```mermaid
flowchart LR
  A["Директива v-on"] --> B["Проверка имени и модификаторов"] --> C["SET_EVENT"] --> D["Прямой или делегированный обработчик"]
```

```js
import { compileTemplate } from '@vue/compiler-sfc'
for (const event of ['click', 'click.delegate', 'click.stop']) {
  const source = '<button @' + event + '="save">OK</button>'
  const result = compileTemplate({ source, filename: 'Buy.vue', id: 'buy', vapor: true })
  if (result.errors.length) throw result.errors[0]
  console.log(event, result.code)
}
```

| Вариант | Что нашлось в модуле |
|---|---|
| `click` | Регистрация через `on` на кнопке |
| `click.delegate` | Вызов `delegateEvents` и ссылка на обработчик в `$evtclick` |
| `click.stop` | Прямой путь и обёртка `withModifiers` |

Трансформация проверяет статическое имя события, допустимый тип и модификаторы. Опции `capture`, `passive` или `once` мешают выбору пути делегирования. Важны и другие обработчики этого события с `stop` на том же элементе. Поле `$evtclick` — деталь сгенерированного кода, на неё нельзя опирать контракт приложения.

При отладке клика по вложенному значку отдельно посмотрите путь всплытия, цель и место регистрации. Один слушатель в корне не говорит, что на кнопке отсутствует логика.

## Ссылки на исходный код

- [`packages/compiler-vapor/src/transforms/vOn.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/transforms/vOn.ts)
- [`packages/compiler-vapor/src/generators/event.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/event.ts)
- [`packages/runtime-vapor/src/dom/event.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/event.ts)

## Связанное

[[00 vapor architecture]] · [[compile template to dom ops]]
