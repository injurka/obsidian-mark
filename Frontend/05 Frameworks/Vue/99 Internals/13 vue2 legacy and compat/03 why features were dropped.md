---
type: internal
tags:
  - vue/internals
  - vue/internals/legacy
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue 2 to Vue 3 Migration]]"
---

# Почему от некоторых фич Vue 2 отказались?

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue 2 to Vue 3 Migration]].
> Версия исходников · [Vue 3.5.47 · componentPublicInstance.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentPublicInstance.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- Решение продиктовано тремя ограничениями сразу: статическая типизация (TS), AOT-оптимизация компилятора и tree-shaking — каждая удалённая фича ломала хотя бы одно.
- Фильтры: парсер Vue 2 держал отдельный regex на `|` и генерировал `_s(_f("uppercase")(msg))` — резолв в рантайме, типы не выводятся; в Vue 3 шаблон компилируется в обычный JS-вызов.
- Event Bus: `$on`/`$off`/`$once` висели на каждом инстансе, раздувая память даже у простого `<span>`; удаление облегчило `ComponentInternalInstance`, шину вынесли во внешние микро-библиотеки (`mitt`).
- `inline-template`: шаблон компилировался в браузере (требовал runtime-компилятора), а лексический скоуп определялся в рантайме — статический анализ и tree-shaking невозможны.
- `$children`: порядок массива не гарантировался при async-рендеринге и `<Suspense>`; заменён template refs (`ref="child"`), жёстко привязанными к переменной.
- Без этих фич компилятор ставит `PatchFlags` (например, `PatchFlags.TEXT`), и рантайм пропускает diff атрибутов, обновляя только текстовый узел.

## 2. Визуализация (Mermaid)
Влияние "inline-template" и фильтров на конвейер компиляции (Почему они ломали оптимизацию).

```mermaid
graph TD
    subgraph Vue 3 Optimized Pipeline
        SFC[SFC / Setup] --> C[Compiler]
        C -- "Static Analysis" --> B[Block Tree / Hoisted VNodes]
        B --> R1[Fast Runtime Render]
    end

    subgraph Vue 2 Legacy Blockers
        T[Template with Filters] --> |"Cannot predict filter behavior"| DO[Deoptimization]
        IT[inline-template] --> |"Scope is resolved at runtime"| DO
        DO --> R2[Slow VNode Diffing]
    end
```

## 3. Ссылки на исходный код (Source Code References)
- **Удаленный Event Bus:** В Vue 3 базовый класс компонента очищен. См. [`packages/runtime-core/src/componentPublicInstance.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentPublicInstance.ts) (Там больше нет свойств `$on`).
- **Трансформация выражений:** [`packages/compiler-core/src/transforms/transformExpression.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/transformExpression.ts) (Фильтры делали парсинг JS-выражений нестандартным).
- Канон: [[Vue 2 to Vue 3 Migration]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)

### Фильтры (Filters: `{{ msg | uppercase }}`)
В Vue 2 парсер шаблонов содержал кастомный regex для поиска символа `|`, что усложняло парсинг. В Vue 3 шаблоны компилируются в стандартные JS-выражения (AST AST).
Фильтры ломают **Type Inference**. В TypeScript невозможно адекватно типизировать пайплайн фильтров внутри строки шаблона.

```typescript
// То как Vue 2 видел это:
_s(_f("uppercase")(msg)) // _f резолвится в RUNTIME

// Как Vue 3 заставляет делать (Computed / Methods):
uppercase(msg) // Обычный JS вызов. TypeScript легко выводит типы! Компилятор может это анализировать.
```

### Event Bus (`$on`, `$off`, `$once`)
В Vue 2 класс компонента наследовался от `EventEmitter` (или реализовывал его паттерн). Это означало, что *каждый* инстанс компонента (даже если это простой `<span>`) нес в себе логику шины событий, увеличивая потребление памяти.
Удаление Event Bus позволило сделать `ComponentInternalInstance` гораздо легковеснее. Теперь для шины рекомендуется использовать внешние микробиблиотеки (например, `mitt`), которые не загрязняют ядро.

### Inline Templates
Позволяли передавать HTML внутрь компонента, который он использовал как свой шаблон. Это катастрофа для компилятора:
1. Шаблон должен компилироваться в **браузере** (Runtime Compiler), что требует поставки тяжелой сборки Vue.
2. Область видимости переменных (Lexical Scope) определялась динамически, ломая любые надежды на Tree-Shaking и статический анализ.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **`$children`:** Доступ к дочерним компонентам через массив `$children` был крайне хрупким. Порядок элементов в массиве не гарантировался при асинхронном рендеринге или использовании `<Suspense>`. Во Vue 3 оставлен только паттерн Template Refs (`ref="child"`), который жестко связывает элемент с конкретной переменной, что безопасно для типизации и предсказуемо при рефафакторинге.
- **Micro-optimizations ядра:** Отказ от этих фич позволил команде Vue 3 реализовать **PatchFlags**. Если компилятор видит, что данные статические (нет динамических фильтров, неявных инлайн-скоупов), он помечает VNode битовым флагом (например, `PatchFlags.TEXT`), и движок рендеринга вообще не тратит время на Diffing атрибутов этого узла, обновляя только текстовый узел.
