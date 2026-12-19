---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-13
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# 01 Compiler Vapor: Intermediate Representation (IR)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **`OperationNode`** — плоский список инструкций (`{ type: IRNodeTypes.SET_TEXT, element: 1, value }`), который наполняют трансформеры вместо прямой генерации строк.
- **Зачем прослойка:** Vapor-codegen плоский (сначала навигация к узлам, потом эффекты), а AST — дерево; преобразовать одно в другое «на лету» нельзя.
- **Оптимизации на IR:** группировка эффектов одного узла, дедупликация статических строк шаблонов, сворачивание путей навигации (`children(n0, 0, 1)`).
- **`RootIRNode`** держит секции `template`/`operation`/`effect` плюс таблицу шаблонов — это единственный контракт между трансформерами и кодогенератором.

## Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> AST: @vue/compiler-dom (parse)
    
    state "Transform Phase" as Transform {
        AST --> IR
        note right of IR
        Узлы дерева превращаются
        в плоские списки операций:
        - Опереции создания (template)
        - Операции эффектов (renderEffect)
    end note
    }
    
    state "Codegen Phase" as Codegen {
        IR --> JavaScriptString: String generation
    }
    
    JavaScriptString --> [*]
```

## Списки исходного кода (Source Code References)

- `packages/compiler-vapor/src/ir/index.ts` — Определения типов (RootIRNode, TemplateIRNode, VaporDirectiveNode и т.д.).
- `packages/compiler-vapor/src/transform.ts` — Генерация IR из AST.

## Разбор реализации (Code Deep Dive)

Вместо генерации кода напрямую, трансформеры Vapor Mode собирают массивы объектов `OperationNode`.

```typescript
// packages/compiler-vapor/src/ir/index.ts (упрощенно)
export interface RootIRNode {
  type: IRNodeTypes.ROOT
  template: string[] // Статические куски HTML
  dynamic: DynamicInfo // Инфа о динамических узлах
  effect: IREffect[] // Эффекты (v-bind, text interpolation)
  operation: IROperation[] // Операции (insert, prepend)
}

export interface SetTextIRNode extends IRNode {
  type: IRNodeTypes.SET_TEXT
  element: number // ID узла в IR
  value: SimpleExpressionNode // Выражение (например, `ctx.count`)
}
```

При обходе AST компилятор не пишет `setText(n1, count)`. Он добавляет в `effect` массив объект:
`{ type: IRNodeTypes.SET_TEXT, element: 1, value: ... }`.

Почему так? Потому что на этапе кодогенерации компилятор может:
1. Сгруппировать эффекты для одного узла.
2. Дедуплицировать статические строки шаблонов.
3. Оптимизировать пути навигации (`children(n0, 0, 1)`).

## Оптимизации и Edge Cases (Подводные камни)

1. **Мемоизация путей:** Поиск элемента в DOM имеет стоимость. В IR Vapor хранит массив `DynamicInfo`, который описывает путь к динамическому узлу (индексы детей). При генерации кода это превращается в вызов `children(n0, 1, 2)`. Это позволяет обойти DOM единожды и сохранить ссылку (`n1`), вместо того чтобы в каждом эффекте искать элемент заново.
2. **Сепарация статики и динамики:** IR жестко разделяет `template` (что можно клонировать) и `effect` (что нужно оборачивать в реактивность). Это позволяет компилятору собрать весь статический HTML в одну строку на уровне RootIRNode, даже если он был разбросан по разным веткам AST.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
