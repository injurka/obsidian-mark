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

# Reactivity Transform (Legacy)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`$ref`/`$computed` были compile-macro в `compiler-sfc`,** а не рантайм-обёрткой: `let count = $ref(0)` превращался в `let count = ref(0)`.
- **Пайплайн:** Babel AST → поиск вызовов `$ref`/`$computed` → имена в `Set` (`refBindings`) → замена каждого `Identifier` из набора на `MemberExpression` `count.value`.
- **Замена работает только в `<script setup>`** и только для имён из `refBindings` — обычные `ref()` не преобразовывались.
- **Фича удалена из ядра в 3.3:** типы (переменная помечена примитивом, ведёт себя как реф) и «невидимая» реактивность без `.value`.
- **Живёт как внешний плагин** `@vue-macros/reactivity-transform`; рантайм-аналог — `unref(val)` (`isRef(val) ? val.value : val`).

## 2. Визуализация (Mermaid)

```mermaid
flowchart LR
    subgraph Исходный код ["Исходный код (Developer DX)"]
        A["let count = $ref(0) <br/> count++"]
    end

    subgraph Compiler ["Compiler (vue/compiler-sfc)"]
        B[AST Parsing] --> C[AST Transformation]
        C -->|Инжектирование .value| D
    end

    subgraph Runtime ["Сгенерированный код (Runtime)"]
        D["import { ref } from 'vue'<br/>let count = ref(0)<br/>count.value++"]
    end

    A --> B
```

## 3. Ссылки на исходный код
- Фича была удалена из `@vue/compiler-sfc`. Сейчас её можно использовать только через внешний плагин экосистемы: `Vue Macros` (`@vue-macros/reactivity-transform`).
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Как это работало под капотом компилятора:

1. Компилятор парсил AST с помощью Babel.
2. Он искал вызовы `$ref`, `$computed`.
3. Сохранял имена переменных в специальный Set (например, `refBindings: Set<string>`).
4. При обходе остального дерева (AST Traversal), каждый раз, когда компилятор встречал `Identifier` (идентификатор), имя которого было в `refBindings`, он заменял его на `MemberExpression` (свойство объекта): `Identifier.value`.

```javascript
// Псевдокод компилятора:
if (node.type === 'Identifier' && refBindings.has(node.name)) {
  return createMemberExpression(node, createIdentifier('value'))
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Альтернатива (defineModel):** Одной из главных причин использования `$ref` была деструктуризация `props`. В современных версиях Vue эта проблема решена через макрос `defineProps` (с реактивной деструктуризацией) и макрос `defineModel()`, которые предоставляют отличный DX без "скрытой" магии `.value` по всему файлу.
- **Использование `unref`:** В случаях, когда тип переменной неизвестен (это реф или примитив?), инженеры часто используют `unref(val)`. Это безопасная рантайм-альтернатива компиляторным макросам: `val = isRef(val) ? val.value : val`.
