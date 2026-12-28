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

# Preamble и Хелперы (Preamble & Helpers)

> Версия исходников · [Vue 3.5.47 · codegen.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Реестр хелперов:** каждый рантайм-хелпер — `Symbol` в `runtimeHelpers.ts` (`TO_DISPLAY_STRING`, `CREATE_VNODE`, …); фаза transform наполняет `context.helpers` через `context.helper(...)`, набор попадает в `ast.helpers`.
- **Генерация:** `genModulePreamble` превращает символы в импорты с алиасом `X as _X`, `genFunctionPreamble` — в деструктуризацию из глобального `Vue`.
- **Префикс `_`** защищает от коллизий с пользовательскими данными (`createVNode` в `setup`) и даёт минификатору свободу переименования.
- **Порядок преамбулы:** импорты/деструктуризация → `genHoists(ast.hoists)` → тело `render`; хоисты объявляются до функции, потому что на них ссылается тело.
- **Tree-shaking:** в бандл попадают только реально использованные хелперы; для SSR набор подменяется (`ssrInterpolate` вместо `createVNode`).

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Transform Phase"] -->|"Encounter v-on"| B["context.helper(RESOLVE_COMPONENT)"]
    A -->|"Encounter {{ }}"| C["context.helper(TO_DISPLAY_STRING)"]

    B & C --> D["AST contains Set of required helpers"]

    D --> E["Codegen Phase"]
    E --> F["Generate Preamble"]
    F --> G["import { resolveComponent as _resolveComponent, toDisplayString as _toDisplayString } from 'vue'"]

    E --> H["Generate render() function"]
    H --> I["Uses _resolveComponent and _toDisplayString"]
```

## Ссылки на исходный код

- **Кодогенератор:** [`packages/compiler-core/src/codegen.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts) (функции `generate`, `genModulePreamble`, `genFunctionPreamble`)
- **Справочник хелперов:** [`packages/compiler-core/src/runtimeHelpers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/runtimeHelpers.ts)

## Разбор реализации (Code Deep Dive)

В контексте трансформации есть набор (Set) `helpers`. При обходе AST плагины добавляют туда Symbol'ы.

```typescript
// Упрощенная выдержка из compiler-core/src/runtimeHelpers.ts
export const TO_DISPLAY_STRING = Symbol('toDisplayString')
export const CREATE_VNODE = Symbol('createVNode')
// ... и еще около 40 других

// Упрощенная выдержка из compiler-core/src/codegen.ts
function genModulePreamble(
  ast: RootNode,
  context: CodegenContext,
  genScopeId: boolean
) {
  const { push, helpers } = context

  if (helpers.size > 0) {
    // 1. Собираем имена импортов на основе Symbol'ов из ast.helpers
    const imports = Array.from(helpers).map(s => {
      const helperName = helperNameMap[s]
      // Создаем алиас: toDisplayString as _toDisplayString
      return `${helperName} as _${helperName}`
    })

    // 2. Генерируем строку импорта
    push(`import { ${imports.join(', ')} } from "vue"\n`)
  }

  // 3. Генерация статических хоистов (Static Hoists)
  genHoists(ast.hoists, context)
}
```

Все рантайм-хелперы в сгенерированном коде имеют префикс `_` (например, `_createVNode`). Это сделано для того, чтобы гарантированно избежать коллизий имен с переменными пользователя (вдруг у него в данных компонента есть переменная `createVNode`).

## Оптимизации и Edge Cases (Подводные камни)

1. **Tree-Shaking на уровне компилятора:** Именно благодаря этому механизму Vue 3 может поставляться как 16kb (min+gzip). Хелперы (такие как `vShow`, `withDirectives`, `renderList`, `Transition`) импортируются как ES-модули только при их фактическом наличии в AST. Сборщики (Webpack, Vite/Rollup) легко выкидывают неиспользуемый код.
2. **Алиасинг хелперов:** Почему импорты переименовываются через `as _...`? Помимо защиты от коллизий, это дает выигрыш в размере сжатого кода. Минификаторы (Terser/esbuild) могут безопасно сжимать имена локальных переменных (например, `_toDisplayString` превратится в `_a`).
3. **SSG / SSR особенности:** Если шаблон компилируется для серверного рендеринга (SSR), компилятор подменяет набор хелперов. Например, вместо `CREATE_VNODE` будет импортирован серверный `SSR_INTERPOLATE` из пакета `@vue/server-renderer`, который генерирует строковый HTML, а не VDOM объекты. Preamble гибко адаптируется под платформу.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
