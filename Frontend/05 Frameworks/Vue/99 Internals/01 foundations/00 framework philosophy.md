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

# Философия и Макроархитектура Vue: Compiler-Informed Runtime

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · compile.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)

- **Push на уровне компонента:** у инстанса один `ReactiveEffect`; `trigger` не рендерит, а вызывает `scheduler` → `queueJob(update)`, поэтому обновления батчатся в пределах микротаска.
- **Pull внутри компонента:** `componentUpdateFn` вызывает `renderComponentRoot(instance)` и сравнивает `prevTree`/`nextTree` через `patch()`; адресной перерисовки поддерева нет.
- **Compiler-Informed:** компилятор проставляет `patchFlag` (битовая маска: `TEXT = 1`, `CLASS = 2`, `PROPS = 8`, `CACHED = -1`) и поднимает статику в `_hoisted_N`; `patchElement` проверяет один бит вместо перебора пропсов.
- **Block Tree:** `openBlock()`/`createBlock()` собирают `dynamicChildren` — плоский массив динамических потомков; апдейт идёт по нему, статика не обходится.
- **Vapor:** тот же push-путь без VNode — шаблон компилируется в прямые `host*`-операции, эффект вызывает их напрямую, стык с VDOM-компонентами сохраняется.

## 2. Визуализация (Mermaid)

Диаграмма ниже описывает симбиоз компилятора, реактивности и рендерера (основа ядра).

```mermaid
graph TD
    subgraph Compiler Phase["Build Time - @vue/compiler-sfc"]
        T["Template String"] -->|"Parse"| AST["AST"]
        AST -->|"Transform"| TAST["Transformed AST\n+ Hoisted Statics"]
        TAST -->|"Generate"| R["Render Function\nwith Patch Flags"]
    end

    subgraph Runtime Phase["Browser - @vue/runtime-core"]
        R -->|"Execute"| VNode["VNode Tree\n+ Block Tree"]

        subgraph Reactivity System["@vue/reactivity"]
            State["Reactive State\nProxies"] -->|"Track"| RenderEffect
            RenderEffect -->|"Trigger"| JobQueue["Scheduler Queue"]
            JobQueue -->|"Run"| ComponentUpdate
        end

        ComponentUpdate -->|"Calls"| R
        VNode -->|"Fast Path Diffing"| Patching
    end

    subgraph DOM Phase["@vue/runtime-dom"]
        Patching -->|"DOM Ops"| DOM["Real DOM"]
    end
```

## 3. Ссылки на исходный код (Source Code References)

* **Точка входа компилятора:** [`packages/compiler-core/src/compile.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts) — оркестрация парсинга, трансформации и кодогенерации.
* **Связка Реактивности и Рендерера:** [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts) — функция `setupRenderEffect` внутри `mountComponent`.
* **Флаги оптимизации:** [`packages/shared/src/patchFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) и [`packages/shared/src/shapeFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/shapeFlags.ts) — битовые маски для ускорения рантайма.
* Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

### Мост между Reactivity и Runtime (setupRenderEffect)
Суть гибридной модели скрыта в создании специального реактивного эффекта, оборачивающего функцию рендеринга компонента.

```typescript
// Упрощенный код из packages/runtime-core/src/renderer.ts
const setupRenderEffect = (
  instance: ComponentInternalInstance,
  initialVNode: VNode,
  container: RendererElement
) => {
  // Компонент обновляется через Reactive Effect
  const componentUpdateFn = () => {
    if (!instance.isMounted) {
      // Инициализация (Mount)
      const subTree = (instance.subTree = renderComponentRoot(instance))
      patch(null, subTree, container)
      instance.isMounted = true
    } else {
      // Обновление (Update/Patch)
      let { next, vnode } = instance
      if (next) {
        updateComponentPreRender(instance, next)
      }
      // Перегенерируем VDOM (выполняем render-функцию, которая отслеживает Proxy)
      const nextTree = renderComponentRoot(instance)
      const prevTree = instance.subTree
      instance.subTree = nextTree

      // Диффаем старое и новое дерево.
      patch(prevTree, nextTree, hostParent, anchor)
    }
  }

  // ReactiveEffect (из @vue/reactivity) связывает чтение Proxy внутри render-функции с перерисовкой
  const effect = (instance.effect = new ReactiveEffect(
    componentUpdateFn,
    () => queueJob(update), // Scheduler (batching) - триггер не вызывает рендер синхронно!
    instance.scope // Привязка к effect scope компонента
  ))

  const update = (instance.update = () => effect.run())
  update()
}
```

### Compiler-Informed Runtime: Как это выглядит в коде
Допустим, у нас есть шаблон:
```html
<div>
  <span>Статика</span>
  <span>{{ dynamic }}</span>
</div>
```

Компилятор сгенерирует следующий JavaScript:
```typescript
import { createElementVNode as _createElementVNode, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock } from "vue"

export function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", null, [
    _createElementVNode("span", null, "Статика"),
    _createElementVNode("span", null, _toDisplayString(_ctx.dynamic), 1 /* TEXT */)
  ]))
}
```
**Важные архитектурные детали здесь:**
1. `_openBlock()` и `_createElementBlock()` создают структуру, известную как **Block Tree**. Блок отслеживает только *динамические* узлы внутри себя.
2. `1 /* TEXT */` — это **Patch Flag**. Когда рантайм `patch` дойдет до этого VNode, он не будет проверять атрибуты, классы или дочерние элементы. Он сделает быстрый путь: `if (patchFlag & PatchFlags.TEXT) hostSetText(...)`.

## 5. Оптимизации и Edge Cases (Подводные камни)

### Битовые операции (Bitwise Flags)
Ядро Vue интенсивно использует побитовые маски (`ShapeFlags` и `PatchFlags`).
Вместо хранения объекта конфигурации `{ isElement: true, hasChildren: true, ... }`, тип и структура VNode кодируется одним числом (bitmap).
* **Причина:** Операция `vnode.shapeFlag & ShapeFlags.ELEMENT` выполняется процессором за один такт. Это в сотни раз быстрее, чем чтение свойства объекта (т.к. движок JS должен пройти по hidden classes / shape tree объекта в памяти).
* Это критически важно в цикле `patch`, который может вызываться тысячи раз за фрейм.

### Flat Arrays для Block Tree
Когда создается Block Tree, массив динамических потомков (`dynamicChildren`) строится как плоский массив (flat array), игнорируя реальную вложенность DOM.
* Узел-контейнер хранит прямую ссылку на *любого* глубоко вложенного динамического потомка.
* Во время обновления (re-render) Vue диффает только массив `dynamicChildren`, обходя 90% реального VDOM-дерева. Это решает проблему "налога на VDOM" (VDOM tax), за который часто критикуют React.

### Декомпозиция и Tree-Shaking
Каждая внутренняя сущность, будь то `keep-alive`, директивы `v-model` или специфичные хуки (например, `onMounted`), экспортируется как отдельная функция в ES-модуле (ESM).
* Ядро Vue спроектировано так, чтобы не иметь глобального объекта состояния `Vue`, в который "зашито" всё.
* Благодаря этому современные сборщики (Vite, Rollup, webpack) могут применять *Dead Code Elimination* (Tree-shaking). Если приложение не использует `<transition>`, код стейт-машины транзишенов вообще не попадет в финальный бандл.


Вариант с выносом VNode выше иллюстрирует идею повторного использования. Точный вывод Vue 3.5.47 с разделением объекта атрибутов и кэша экземпляра приведён в [[static hoisting analysis]].
