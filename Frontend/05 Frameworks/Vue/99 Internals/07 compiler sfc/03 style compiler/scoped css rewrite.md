---
type: internal
tags:
  - vue/internals
  - vue/internals/sfc
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[SFC]]"
---

# Scoped CSS Rewrite

> Версия исходников · [Vue 3.5.47 · compileStyle.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileStyle.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Идентификатор:** один хеш на компонент (`data-v-xxxxxxxx`); шаблонный компилятор добавляет его к DOM-узлам через `setScopeId`.
- **Плагин `stylePluginScoped`:** PostCSS-плагин `add-id` обходит правила и переписывает `node.selector` через `postcss-selector-parser`.
- **Позиция вставки:** атрибут добавляется к `selector.last` — `.btn .icon` → `.btn .icon[data-v-xxx]`, а не к первому сегменту.
- **Псевдонимы:** `:deep(.b)` снимает хеш с внутреннего селектора (`.a[data-v-xxx] .b`), `:slotted()` ставит хеш с суффиксом `-s`, `:global()` не получает хеша.
- **`@keyframes`:** имена собираются в отдельную карту (`keyframes`), чтобы не пересекаться между компонентами.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[SFC .vue] --> B[Generate Hash: data-v-123]
    B --> C{Split Blocks}

    C -->|Template| D[Template Compiler]
    D --> E[Inject attribute into AST nodes]
    E --> F["render(): h('div', { 'data-v-123': '' })"]

    C -->|Style scoped| G["Style Compiler / PostCSS"]
    G --> H[Parse CSS rules]
    H --> I["Append [data-v-123] to selectors"]
    I --> J[".btn[data-v-123] { color: red; }"]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/compileStyle.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileStyle.ts) — оркестратор компиляции стилей.
- [`packages/compiler-sfc/src/style/pluginScoped.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/style/pluginScoped.ts) — кастомный PostCSS плагин, который переписывает селекторы.

## 4. Разбор реализации (Code Deep Dive)
Ядром механизма является плагин `stylePluginScoped`, который работает в процессе обработки абстрактного синтаксического дерева CSS (CSS AST).

```typescript
// packages/compiler-sfc/src/style/pluginScoped.ts (упрощенно)
import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'

const plugin = postcss.plugin('add-id', (options) => {
  return (root) => {
    const id = options.id // например, 'data-v-123456'
    const keyframes = Object.create(null)

    root.each(function rewriteSelector(node) {
      if (node.type === 'rule') {
        // Парсим строку селектора (например, .btn .icon)
        node.selector = selectorParser(selectors => {
          selectors.each(selector => {
            let node = null

            // Ищем правильное место для вставки атрибута.
            // Нужно вставить его к последнему элементу селектора:
            // .btn .icon -> .btn .icon[data-v-123456]
            node = selector.last

            // Создаем и добавляем узел селектора атрибута
            selector.insertAfter(
              node,
              selectorParser.attribute({
                attribute: id
              })
            )
          })
        }).processSync(node.selector)
      }
    })
  }
})
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Deep Selectors (`:deep()`)**: Иногда нужно, чтобы родительский компонент стилизовал внутренности дочернего. PostCSS плагин Vue знает про псевдокласс `:deep()`. Когда он встречает `.a :deep(.b)`, он вставляет хеш `data-v` к `.a`, а `.b` оставляет без хеша. В итоге получается `.a[data-v-123] .b`, что позволяет правилу пробивать инкапсуляцию вниз по дереву.
- **Global (`:global()`) и Slotted (`:slotted()`)**: Аналогично плагин обрабатывает слоты. Контент слота рендерится родителем (имеет хеш родителя), но физически находится внутри ребенка. `:slotted` добавляет специальный хеш (postfix `-s`) для нацеливания на этот контент.
- **Performance**: PostCSS достаточно медленный. Vue оптимизирует процесс, кэшируя обработку блоков стилей и применяя трансформацию только к блокам с атрибутом `scoped`.

## Связанное

- [[SFC]] — канон темы
