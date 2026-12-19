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

# 02 Runtime Vapor: Direct DOM Operations

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **DOM Ops** — низкоуровневый API рантайма (`insert`, `prepend`, `remove`, `setText`, `setProp`), который вызывает только сгенерированный код.
- **Требования:** инлайнируемость и мономорфность для JIT — никакой логики и десятков проверок, как в `patch` у VDOM.
- **`setText` нормализует значение** (`null`/массивы/объекты → строка), чтобы приведение типов не раздувало сгенерированный код.
- **`setText` диффит по значению** (`if (node.textContent !== value)`): запись того же значения триггерит style recalculation.

## Визуализация (Mermaid)

```mermaid
classDiagram
    class VaporRuntimeDOM {
        +insert(node, parent, anchor)
        +prepend(parent, ...nodes)
        +remove(node, parent)
        +setText(node, text)
        +setHtml(node, html)
        +setClass(node, value)
        +setStyle(node, value)
    }
    
    class VDOMPatching {
        +patch(n1, n2, container)
        +patchChildren(...)
        +patchProps(...)
    }
    
    note for VaporRuntimeDOM "Прямые C-like вызовы<br/>(O(1) complexity)"
    note for VDOMPatching "Сложные деревья условий<br/>и рекурсия (O(N))"
```

## Списки исходного кода (Source Code References)

- `packages/runtime-vapor/src/dom/element.ts` — Вставка и удаление узлов (`insert`, `remove`).
- `packages/runtime-vapor/src/dom/prop.ts` — Работа со свойствами.
- `packages/runtime-vapor/src/dom/style.ts` — Работа со стилями (inline styles).

## Разбор реализации (Code Deep Dive)

Рассмотрим, как реализована простейшая операция — обновление текста:

```typescript
// packages/runtime-vapor/src/dom/element.ts (упрощенно)

export function setText(node: Node, text: unknown) {
  // Нормализация значения: null/undefined становятся пустой строкой
  const value = text == null ? '' : String(text)
  
  // Прямое мутирование DOM
  if (node.textContent !== value) {
    node.textContent = value
  }
}

export function insert(node: Node, parent: Node, anchor: Node | null = null) {
  parent.insertBefore(node, anchor)
}
```

Казалось бы, зачем нужна функция `setText`, если можно просто написать `node.textContent = value` в скомпилированном коде?
Причины две:
1. **Нормализация и приведение типов:** Шаблоны Vue допускают передачу `null`, массивов, объектов. Функция гарантирует безопасное приведение к строке, не раздувая скомпилированный код.
2. **Diffing на уровне значения:** Проверка `if (node.textContent !== value)` предотвращает ненужные вызовы C++ API браузера. Изменение свойства DOM-узла (даже на такое же значение) может триггерить внутренние пересчеты стилей (Style Recalculation) в движке браузера.

## Оптимизации и Edge Cases (Подводные камни)

1. **Работа с Классами (`setClass`):** Во Vue классы могут быть массивами, объектами или строками. `setClass` в Vapor инкапсулирует логику нормализации и напрямую работает с `element.className` (что быстрее, чем `classList.add/remove` в массовых операциях, так как перезаписывает строку целиком).
2. **Фрагменты (Fragments):** Вставка множества элементов. Если узел — это массив (результат `template()` с несколькими корневыми элементами), `insert` рекурсивно или через цикл вставит их все.
3. **Мономорфизм:** Функции спроектированы так, чтобы принимать аргументы одного и того же типа. Это позволяет JIT-компилятору браузера (например, TurboFan в V8) оптимизировать эти функции до нативного машинного кода без проверок типов на лету.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
