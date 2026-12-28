---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Normalize VNode

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · vnode.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`normalizeVNode(child)` — четыре выхода:** `null`/`boolean` → `createVNode(Comment)`, массив → `createVNode(Fragment, null, child.slice())`, готовый VNode (`isVNode`) → `cloneIfMounted(child)`, примитив → `createVNode(Text, null, String(child))`.
- **`cloneIfMounted` — защита от общего `el`:** возвращает исходный объект, если `child.el === null` и флаг не `PatchFlags.CACHED` (в более ранних сборках — `HOISTED`), либо если задан `child.memo`; иначе делает `cloneVNode` (поверхностную копию).
- **Comment как anchor:** `v-if="false"` даёт `<!---->` вместо `null`; без узла-заглушки `patch` не знает точку вставки при следующем переключении.
- **`Fragment` копирует массив через `slice()`** — нормализованный VNode не алиасит пользовательский массив.
- **Fast-path без аллокаций:** функция вызывается на каждом рендере для динамических детей, поэтому везде, где безопасно, возвращается исходный объект, чтобы не грузить GC.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Raw Input in children] --> B{"normalizeVNode(child)"}

    B -->|null / boolean| C[Comment VNode 'v-if']
    B -->|Array| D[Fragment VNode]
    B -->|"Object (Уже VNode)"| E{Есть ли у него el?}
    B -->|String / Number| F[Text VNode]

    E -->|"Да (Клонирование)"| G[Cloned VNode]
    E -->|Нет| H[Оригинальный VNode]

    C --> I[Standard VNode Tree]
    D --> I
    F --> I
    G --> I
    H --> I
```

## Ссылки на исходный код (Source Code References)
- **Нормализация:** [`packages/runtime-core/src/vnode.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/vnode.ts) (функции `normalizeVNode` и `cloneIfMounted`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В исходном коде нормализация обрабатывает несколько сценариев. Особо важен случай с клонированием присланных VNode.

```typescript
// packages/runtime-core/src/vnode.ts

export function normalizeVNode(child: VNodeChild): VNode {
  if (child == null || typeof child === 'boolean') {
    // Пустые значения (v-if="false") становятся Comment нодами
    // Это нужно как плейсхолдер для DOM, чтобы знать куда вставить элемент, когда условие станет true
    return createVNode(Comment)
  } else if (isArray(child)) {
    // Массивы становятся Фрагментами (Fragment)
    return createVNode(Fragment, null, child.slice())
  } else if (typeof child === 'object') {
    // Это уже объект (скорее всего VNode)
    // cloneIfMounted защищает от повторного использования одного и того же объекта VNode в разных частях дерева
    return cloneIfMounted(child)
  } else {
    // Примитивы (строки, числа) становятся Текстовыми нодами
    return createVNode(Text, null, String(child))
  }
}

export function cloneIfMounted(child: VNode): VNode {
  // Если у VNode уже есть свойство .el, это означает, что он УЖЕ смонтирован в DOM (или был смонтирован).
  // Использование одного и того же VNode в двух местах вызовет баги,
  // так как `el` может указывать только на один физический DOM-элемент.
  // Поэтому мы делаем поверхностную копию (Shallow Clone).
  return (child.el === null && child.patchFlag !== PatchFlags.HOISTED) ||
    child.memo
    ? child
    : cloneVNode(child)
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **HOISTED (Поднятые узлы):** Компилятор Vue 3 использует концепцию *Static Hoisting*. Статические VNode (не меняющиеся от рендера к рендеру) создаются один раз вне функции `render()`. Следовательно, они переиспользуются в каждом рендере. У них флаг `PatchFlags.HOISTED` (-1). Функция `cloneIfMounted` *пропускает* клонирование для `HOISTED` нод (если они уже не смонтированы в другом месте). В DOM рендерере (runtime-dom) поднятые ноды могут даже переиспользовать уже созданные `el` (клонирование через `Node.cloneNode(true)`), что экстремально быстро!
- **Память и GC:** Нормализация происходит каждый рендер-цикл для динамических массивов. Для предотвращения нагрузки на Garbage Collector, `normalizeVNode` старается возвращать исходный объект везде, где это безопасно.
- **Comment Nodes:** `v-if="false"` компилируется не в `null`, а в `Comment` (обычно это `<!---->` в DOM). Это критично для алгоритма diffing: если `div` заменится на "ничто", Vue нужно знать позицию (anchor), чтобы потом вставить `div` обратно. Comment node служит таким "якорем" (anchor).
