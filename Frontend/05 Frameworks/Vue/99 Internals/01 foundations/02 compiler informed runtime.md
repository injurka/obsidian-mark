---
type: internal
tags:
  - vue/internals
  - vue/internals/foundations
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Compiler-Informed Runtime

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · patchFlags.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts). Листинги упрощены для разбора.

**Концепция и Архитектура (Mental Model)**

- **Компилятор проставляет `patchFlag`** — битовый enum из [`packages/shared/src/patchFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts): `TEXT = 1`, `CLASS = 1 << 1`, `STYLE = 1 << 2`, `PROPS = 1 << 3`, `FULL_PROPS = 1 << 4`, `CACHED = -1`, `BAIL = -2`.
- **Статика выносится из рендера:** узлы без флагов становятся `_hoisted_N` и создаются один раз на модуль, а не на каждый вызов `render`.
- **Block Tree:** `openBlock()`/`createBlock()` собирают плоский `dynamicChildren`; `patchBlockChildren` обходит только его, без рекурсии по статике.
- **Fast path в `patchElement`:** `if (patchFlag > 0)`, затем `patchFlag & PatchFlags.X` — проверка одного бита вместо перебора пропсов, классов и стилей.
- **Флаги складываются битами:** `TEXT | CLASS === 3`, отсюда `3 /* TEXT, CLASS */` в сгенерированном коде.
- **Инвариант:** `patchFlag` действителен только для узла, созданного внутри того же блока; `BAIL`/`FULL_PROPS` отключают fast path.

**Визуализация (Mermaid)**

```mermaid
flowchart TD
    Template["HTML Template"] -->|Parse| AST["Abstract Syntax Tree"]

    subgraph Compiler [Compiler Core]
        AST -->|Transform| T_AST["Transformed AST<br/>(Hoisting, Block Generation)"]
        T_AST -->|Codegen| RenderFn["Render Function<br/>(with PatchFlags & Blocks)"]
    end

    subgraph Runtime [Runtime Core]
        RenderFn -->|Execute| VNodeTree["VNode Tree"]
        VNodeTree -->|Diffing - Fast Path| Patch["Patch Dynamic Nodes Only"]
    end

    Compiler -->|AOT / Build Time| Runtime
```

**Ссылки на исходный код**

- [`packages/compiler-core/src/transform.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transform.ts) (Анализ AST и генерация подсказок)
- [`packages/shared/src/patchFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) (Определение битовых флагов)
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) (Функция `patchElement` и работа с флагами)
- [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (Создание VNode и Блоков `openBlock`, `createBlock`)
- Канон темы: [[Reactivity in Depth]]

**Разбор реализации (Code Deep Dive)**

Ключевой механизм оптимизации — **PatchFlags**. Это битовые маски (Bitwise enum), которые компилятор присваивает динамическим узлам.

```typescript
// packages/shared/src/patchFlags.ts (упрощено)
export const enum PatchFlags {
  TEXT = 1,           // Динамический текст (1 << 0)
  CLASS = 1 << 1,     // Динамический класс (2)
  STYLE = 1 << 2,     // Динамический стиль (4)
  PROPS = 1 << 3,     // Динамические пропсы (8)
  FULL_PROPS = 1 << 4,// Ключи пропсов могут меняться (16)
  // ...
  CACHED = -1,       // Статический узел (никогда не меняется)
  BAIL = -2           // Отключение оптимизации
}
```

Когда компилятор встречает шаблон:
```html
<div>
  <p>Static Text</p>
  <p :class="{ active: isActive }">{{ message }}</p>
</div>
```

Он генерирует рендер-функцию, где статика вынесена за пределы рендера (**Static Hoisting**), а корень оборачивается в **Block**. Block — это специальный VNode, который хранит плоский массив (`dynamicChildren`) всех своих динамических потомков.

```typescript
// Сгенерированный код (упрощенно)
import { createElementVNode as _createElementVNode, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock } from "vue"

// Статика поднята вверх: создается один раз
const _hoisted_1 = /*#__PURE__*/_createElementVNode("p", null, "Static Text", -1 /* CACHED */)

export function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", null, [
    _hoisted_1,
    _createElementVNode("p", {
      class: _normalizeClass({ active: _ctx.isActive })
    }, _toDisplayString(_ctx.message), 3 /* TEXT, CLASS */) // PatchFlag = 3 (1 | 2)
  ]))
}
```

В рантайме функция `patchElement` использует эти флаги для сверхбыстрых проверок:

```typescript
// packages/runtime-core/src/renderer.ts (упрощено)
const patchElement = (n1, n2, parentComponent, parentSuspense, isSVG, slotScopeIds, optimized) => {
  const el = (n2.el = n1.el)
  let { patchFlag, dynamicChildren } = n2

  if (patchFlag > 0) {
    if (patchFlag & PatchFlags.FULL_PROPS) {
      // Обновляем все пропсы
      patchProps(el, n2, oldProps, newProps, ...)
    } else {
      if (patchFlag & PatchFlags.CLASS) {
        if (oldProps.class !== newProps.class) {
          hostPatchProp(el, 'class', null, newProps.class, ...)
        }
      }
      // ... аналогично для STYLE и PROPS
    }
    if (patchFlag & PatchFlags.TEXT) {
      if (n1.children !== n2.children) {
        hostSetElementText(el, n2.children)
      }
    }
  }
}
```

**Оптимизации и Edge Cases (Подводные камни)**

1.  **Побитовые операции (Bitwise Masks):** Использование `1 << n` для PatchFlags позволяет комбинировать флаги (`TEXT | CLASS === 3`) и проверять их за доли миллисекунды `(flag & PatchFlags.TEXT)`. Это самая быстрая форма проверки условий в движках V8/SpiderMonkey.
2.  **Block Tree (Плоский массив):** Вместо рекурсивного обхода дерева при обновлении, рантайм итерируется по одномерному массиву `dynamicChildren` текущего блока (например, корня компонента или ветки `v-if`/`v-for`). Вся статика просто игнорируется O(1).
3.  **Vapor Mode (Эволюция):** Хотя Compiler-Informed Runtime значительно ускорил VDOM, создание VNode объектов все еще генерирует мусор для Garbage Collector (GC). **Vapor Mode** (экспериментальная фича Vue 3) делает следующий шаг — компилирует шаблоны напрямую в JS-вызовы DOM API (`document.createElement`, `el.textContent = ...`), полностью избавляясь от Virtual DOM для компонентов, которые поддерживают этот режим.


Вариант с выносом VNode выше иллюстрирует идею повторного использования. Точный вывод Vue 3.5.47 с разделением объекта атрибутов и кэша экземпляра приведён в [[static hoisting analysis]].
