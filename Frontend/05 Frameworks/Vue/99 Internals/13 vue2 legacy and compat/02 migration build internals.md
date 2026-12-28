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

# Архитектура Migration Build (@vue/compat)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue 2 to Vue 3 Migration]].
> Версия исходников · [Vue 3.5.47 · compat](https://github.com/vuejs/core/tree/v3.5.47/packages/runtime-core/src/compat). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- `@vue/compat` — обычный Vue 3 плюс ветки под compile-time константой `__COMPAT__`; в релизном билде она ложна и ветки вырезаются tree-shaking'ом.
- `checkCompatEnabled(key, instance, emitWarning)` читает `instance?.type.compatConfig ?? globalCompatConfig`, по умолчанию в compat-билде `true`, и при включении зовёт `warnDeprecation`.
- Точки перехвата — ключевые операции: `createVNode` (`convertLegacyVModelProps`, `convertLegacyDirectives` — `.native`, `.sync`), парсинг опций компонента, жизненный цикл.
- `$set`/`$delete` в Vue 3 стали no-op, поэтому compat навешивает прокси-обёртку поверх реактивных массивов и объектов, чтобы старый код продолжал работать.
- Цена: отключаются AOT-оптимизации (Block Tree, hoisting) — legacy-синтаксис вроде фильтров требует иной структуры AST; флаг сборщика `__VUE_PROD_COMPAT__` нужен, чтобы вырезать всё из prod.

## 2. Визуализация (Mermaid)
Диаграмма перехвата управления при создании VNode.

```mermaid
flowchart TD
    A[render function / template] --> B(createVNode)
    B --> C{checkCompatEnabled}
    C -- "VUE_PROD_COMPAT=false (Default Vue 3)" --> D[Standard VNode Creation]
    C -- "VUE_PROD_COMPAT=true (Migration Build)" --> E{Is Legacy Feature Used?}
    E -- "Yes (e.g., inline-template)" --> F[Apply Compat Transformation]
    F --> G[Emit Deprecation Warning]
    G --> H[Return Patched VNode]
    E -- "No" --> D
```

## 3. Ссылки на исходный код (Source Code References)
- **Runtime Compat Core:** [`packages/runtime-core/src/compat/`](https://github.com/vuejs/core/tree/v3.5.47/packages/runtime-core/src/compat)
- **Compiler Compat:** [`packages/compiler-core/src/compat/`](https://github.com/vuejs/core/tree/v3.5.47/packages/compiler-core/src/compat)
- **Флаги совместимости:** [`packages/runtime-core/src/compat/compatConfig.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/compat/compatConfig.ts)
- Канон: [[Vue 2 to Vue 3 Migration]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)

В исходниках Vue 3 есть специальный макрос или константа `__COMPAT__`, которая на этапе сборки вырезается (Tree-Shaking) для обычной версии. В Migration Build она равна `true`.

```typescript
// packages/runtime-core/src/vnode.ts (Упрощенно)
export function createVNode(type, props = null, children = null) {
  // ... стандартная логика создания ...

  // Внедрение логики совместимости
  if (__COMPAT__) {
    // Вызов обработчиков для преобразования пропсов/эвентов Vue 2 -> Vue 3
    // Например, конвертация `.native` модификаторов или `.sync`
    convertLegacyVModelProps(vnode)
    convertLegacyDirectives(vnode)
  }

  return vnode
}
```

Проверка конфигурации выполняется через глобальный трекер:

```typescript
// packages/runtime-core/src/compat/compatConfig.ts
export function checkCompatEnabled(
  key: DeprecationTypes,
  instance: ComponentInternalInstance | null,
  emitWarning = true
): boolean {
  // Проверяем глобальный конфиг или конфиг конкретного компонента
  const config = instance?.type.compatConfig || globalCompatConfig
  const enabled = config[key] ?? true // По умолчанию включено в compat-билде

  if (enabled && emitWarning) {
    warnDeprecation(key, instance)
  }
  return enabled
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Удаление из Production:** Migration Build значительно тяжелее обычного (включает весь компилятор для обработки legacy-шаблонов и тяжелые runtime-проверки). Он **не предназначен** для production. Флаг сборщика (например, в Vite/Webpack) `__VUE_PROD_COMPAT__` позволяет вырезать всю эту ветку логики для релизного билда.
- **Оверхед на Proxy:** В Vue 2 геттеры/сеттеры устанавливались на массивы, заменяя методы `push`, `splice` и т.д. В compat-билде Vue 3 делает специальную прокси-обертку поверх реактивных массивов, чтобы методы вроде `$set` и `$delete` (которые стали no-op во Vue 3) продолжали работать и не ломали старый код.
- **Деоптимизация компилятора:** Использование compat-режима отключает многие продвинутые оптимизации компилятора Vue 3 (Block Tree, Hoisting), так как поведение Vue 2 гораздо более динамичное (например, наличие фильтров требует другой структуры AST).
