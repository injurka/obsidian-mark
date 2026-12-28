---
type: internal
tags:
  - vue/internals
  - vue/internals/compiler
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Compiler Optimizations & Static Hoisting]]"
---

# Кеширование обработчиков и v-memo

> Версия исходников · [Vue 3.5.47 · vMemo.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vMemo.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Общий кеш:** оба механизма пишут в массив `_cache`; индекс выдаёт `context.cached++` на этапе компиляции, в рантайме это стабильный слот, переживающий ре-рендеры.
- **`cacheHandlers`:** в `transformOn` инлайн-обработчик оборачивается в `createCacheExpression` → `_cache[n] || (_cache[n] = $event => ...)`; кешируются только статические имена событий (`@[event]` — нет, имя может измениться).
- **`v-memo`:** `transformMemo` (structural transform) на Exit оборачивает `codegenNode` в `withMemo(deps, () => vnode, _cache, index)`; сравнение зависимостей — строгое `===` поэлементно.
- **Эффект `withMemo`:** при совпадении массива возвращается `_cache[index]` с `patchFlag = CACHED`; ленивая функция `() => createVNode(...)` вообще не вызывается, поэтому экономия идёт не только на diff, но и на создании VNode.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    subgraph Event Handler Caching
    A["Template: @click='count++'"] --> B[Codegen]
    B --> C["Emit: _cache[1] || (_cache[1] = () => _ctx.count++)"]
    C --> D[Subsequent Renders use cached fn reference]
    end

    subgraph v-memo
    E["Template: <div v-memo='[item.id]'>"] --> F[Transform Phase]
    F --> G[Wrap in WITH_MEMO node]
    G --> H["Codegen: _withMemo([item.id], () => createVNode(...), _cache, index)"]
    H --> I{Runtime: Did dependencies change?}
    I -- Yes --> J[Execute inner fn, update cache]
    I -- No --> K[Return old VNode from cache, skip diffing]
    end
```

## Ссылки на исходный код

- **Трансформация v-memo:** [`packages/compiler-core/src/transforms/vMemo.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vMemo.ts)
- **Рантайм-хелпер withMemo:** [`packages/runtime-core/src/helpers/withMemo.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/helpers/withMemo.ts)
- **Трансформация v-on (кеширование):** [`packages/compiler-core/src/transforms/vOn.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vOn.ts)

## Разбор реализации (Code Deep Dive)

### Cache Event Handlers

В `transformOn` (плагин, обрабатывающий `v-on`) проверяется настройка `cacheHandlers`.

```typescript
// Упрощенная выдержка из compiler-core/src/transforms/vOn.ts
if (context.cacheHandlers && !isDynamicEvent) {
  // Выделяем уникальный индекс в массивом _cache для этого обработчика
  const cacheIndex = context.cached++

  // Создаем AST-узел для кеширующего выражения:
  // _cache[1] || (_cache[1] = $event => _ctx.count++)
  exp = createCacheExpression(
    cacheIndex,
    exp, // оригинальная функция
    exp.type === NodeTypes.SIMPLE_EXPRESSION && !isFunctionExpression(exp)
  )
}
```
**Важно:** Кешируются только статические имена событий (`@click`). Динамические (`@[event]`) кешировать нельзя, так как имя события может измениться.

### v-memo Трансформация

Директива `v-memo` превращает узел в вызов хелпера `withMemo`.
```typescript
// Упрощенная выдержка из compiler-core/src/transforms/vMemo.ts
export const transformMemo = createStructuralDirectiveTransform(
  'memo',
  (node, dir, context) => {
    // Выделяем слот в кеше компонента
    const cacheIndex = context.cached++

    return () => {
      // На фазе Exit оборачиваем сгенерированный codegenNode в вызов withMemo
      const codegenNode = node.codegenNode || context.currentNode.codegenNode

      node.codegenNode = createCallExpression(
        context.helper(WITH_MEMO), // импорт хелпера _withMemo
        [
          dir.exp!, // массив зависимостей [a, b]
          createFunctionExpression(undefined, codegenNode), // Ленивая функция создания VNode
          `_cache`,
          String(cacheIndex)
        ]
      )
    }
  }
)
```

В рантайме функция `withMemo` сверяет старый массив зависимостей с новым (через строгое равенство `===` каждого элемента). Если они равны, она просто возвращает `_cache[index]` и ставит флаг `patchFlag = CACHED`, блокируя дальнейший diffing.

## Оптимизации и Edge Cases (Подводные камни)

1. **Многократный рендеринг без выделения памяти:** Главная выгода `v-memo` не в том, что мы пропускаем diffing (хотя это тоже хорошо). Выгода в том, что ленивая функция `() => createVNode(...)` **вообще не вызывается**, если зависимости не изменились. Это экономит сотни аллокаций памяти (создания JS-объектов) для больших списков.
2. **`v-memo="[]"` против `v-once`:** Запись `v-memo="[]"` (пустой массив) функционально идентична директиве `v-once`. Vue скомпилирует пустой массив и он никогда не изменится. Однако под капотом `v-once` использует статический хоистинг (Static Hoisting), который еще эффективнее (один объект VNode на весь *модуль*, а не на *экземпляр* компонента в `_cache`).
3. **Недостаток кеширования обработчиков:** Так как обработчик сохраняется в `_cache` экземпляра, он держит ссылку (closure) на те переменные, которые были в скоупе при первом рендере. Vue обходит это, генерируя код так, что функция обращается к `_ctx` (который всегда содержит актуальные данные), а не захватывает локальные `let`/`const` (за исключением переменных `v-for`).

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
