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
> Версия исходников · [Vue 3.5.47 · definePropsDestructure.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/definePropsDestructure.ts). Здесь можно сверить современную деструктуризацию props. Исторический Reactivity Transform из этой версии удалён.

## 1. Концепция и Архитектура (Mental Model)

- **`$ref`/`$computed` были compile-macro в `compiler-sfc`,** а не рантайм-обёрткой: `let count = $ref(0)` превращался в `let count = ref(0)`.
- **Пайплайн:** Babel AST → поиск вызовов `$ref`/`$computed` → имена в `Set` (`refBindings`) → замена каждого `Identifier` из набора на `MemberExpression` `count.value`.
- **В историческом примере со `<script setup>`** преобразование затрагивало обращения к привязке макроса. Для обычного `ref()` сохранялась явная запись `.value`.
- **Эксперимент исключён из ядра в 3.4:** типы (переменная помечена примитивом, ведёт себя как реф) и «невидимая» реактивность без `.value`.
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
  replaceNode(createMemberExpression(node, createIdentifier('value')))
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

В современном коде используй `ref` и явную запись `.value` в JavaScript. Реактивная деструктуризация `defineProps` в Vue 3.5 работает в контексте входных параметров, а `defineModel` описывает связь компонента с `v-model`. Ни один из этих макросов не восстанавливает прежнее преобразование произвольных переменных.

Функция `unref(value)` возвращает текущее значение ref или переданный аргумент. Она полезна для чтения значения, но не превращает последующие присваивания локальной переменной в запись в ref.

[Vue · история Reactivity Transform](https://vuejs.org/guide/extras/reactivity-transform.html) · [[ref vs reactive internals]]
