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

# Что хранит промежуточное представление Vapor

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · index.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/ir/index.ts).

В шаблоне две цены зависят от одного значения. Одной структуры HTML недостаточно для генерации обновлений. Компилятору нужны адреса изменяемых узлов, выражения, порядок операций и границы блоков.

Схема перехода от «AST» к «Код».

```mermaid
flowchart LR
  A["AST"] --> B["RootIRNode"] --> C["BlockIRNode"] --> D["Операции и эффекты"] --> E["Код"]
```

## Как разобрать IR

| Участок | Что искать |
|---|---|
| `RootIRNode.template` | Реестр шаблонов для повторного использования |
| `RootIRNode.block` | Корневой блок с динамической структурой и операциями |
| `block.operation` | Что выполнить при создании блока |
| `block.effect` | Какие выражения читаются при обновлении |
| `block.returns` | Идентификаторы узлов, которые вернёт блок |

```html
<span>{{ price }}</span><span>{{ price + 1 }}</span>
```

В результате компиляции через `compileTemplate` для этого примера одна фабрика шаблона вызывается дважды. Создаются два текстовых узла. В одном `renderEffect` цена читается в локальную переменную и используется для обеих записей. Это наблюдение для конкретного входа. Условные ветви или разные зависимости могут изменить группировку.

Чтобы отследить расхождение, сначала найдите преобразование для директивы. Если в IR уже отсутствует нужная операция, проверяйте transform. При правильном IR и неверном модуле переходите к генератору. Если модуль верен, проверьте его исполнение и адрес целевого узла.

## Ссылки на исходный код

- [`packages/compiler-vapor/src/ir/index.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/ir/index.ts)
- [`packages/compiler-vapor/src/transform.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/transform.ts)
- [`packages/compiler-vapor/src/generators/block.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/block.ts)
- [`packages/compiler-vapor/src/generators/operation.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generators/operation.ts)

## Связанное

[[compile template to dom ops]] · [[reactivity bindings no vdom]]
