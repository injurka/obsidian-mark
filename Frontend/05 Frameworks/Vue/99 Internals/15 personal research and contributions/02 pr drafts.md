---
type: internal
tags:
  - vue/internals
  - vue/internals/research
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Драфты PR (Pull Request Drafts)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · vMemo.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vMemo.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- Черновик: поднять `v-memo` из runtime в compiler — при статичном `dir.exp` (`isStaticExp`) делать `context.hoist(node.codegenNode)` вместо `_withMemo`.
- Иначе генерируется `createCallExpression(context.helper(WITH_MEMO), [dir.exp, createFunctionExpression(undefined, node.codegenNode), '_cache', String(context.cached++)])`.
- Трансформеры — middleware: `transformMemo` идёт вниз по дереву и возвращает коллбек, исполняемый на выходе, поэтому обёртка ложится поверх уже сформированного `codegenNode`.
- `v-for + v-memo`: `_cache` должен быть массивом (слот на итерацию), обязателен `_index`, ключи VNode должны строго совпадать.
- Слоты внутри `v-memo` кэшировать нельзя — нужен bailout-флаг, т.к. у дочернего компонента собственный контекст.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[SFC Template] --> B(parse: AST)
    B --> C(transform)
    C -->|Normal Flow| D[transformElement]
    C -->|v-memo| E[transformMemo]

    E --> F{Dependencies Static?}
    F -- Yes --> G[Hoist Entire VNode / Block]
    F -- No --> H[Inject _withMemo helper]

    G --> I(generate: Render Function)
    H --> I
    I --> J[Runtime]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-core/src/transforms/vMemo.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/vMemo.ts)
- [`packages/compiler-core/src/ast.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts)
- [`packages/runtime-core/src/helpers/withMemo.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/helpers/withMemo.ts)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Как мы модифицируем AST в процессе трансформации компилятора:

```typescript
export const transformMemo: NodeTransform = (node, context) => {
  if (node.type !== NodeTypes.ELEMENT) return

  const dir = findDir(node, 'memo')
  if (!dir || !dir.exp) return

  // Анализируем выражение: если это пустой массив [] или чистая статика
  if (isStaticExp(dir.exp)) {
    // PR IDEA: полностью поднимаем (Hoist) ноду, избегая проверок в рантайме
    node.codegenNode = context.hoist(node.codegenNode!)
    return
  }

  return () => {
    // Внедряем withMemo wrapper для генерации кода
    // _withMemo(dir.exp, () => _createBlock(...), _cache, _index)
    node.codegenNode = createCallExpression(context.helper(WITH_MEMO), [
      dir.exp,
      createFunctionExpression(undefined, node.codegenNode),
      `_cache`,
      String(context.cached++)
    ])
  }
}
```
**Комментарий**: Трансформеры во Vue работают как Middleware (сначала идут вниз по дереву, возвращая коллбеки (closures), которые затем вызываются при движении вверх). Это позволяет `transformMemo` обернуть уже сформированный дочерний `codegenNode`.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **v-for + v-memo**: Самый сложный edge-case. Когда `v-memo` используется внутри `v-for`, кэш должен быть массивом (по одному на итерацию), а ключи VNode должны строго совпадать. Мы передаем индекс `_index` в хелпер `_withMemo`.
- **Slot Functions**: Если внутри `v-memo` передаются слоты (slots) в дочерний компонент, функция слота не может быть полностью закеширована, так как дочерний компонент может иметь свой контекст. В таком случае компилятор должен выбросить bailout-флаг, отключающий оптимизацию.
