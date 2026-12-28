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

# `v-bind` in CSS Variables

> Версия исходников · [Vue 3.5.47 · cssVars.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/style/cssVars.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Извлечение:** `parseCssVars` проходит по `style.content` регуляркой `v-bind(...)` — без парсинга CSS AST, ради скорости; имена складываются в `descriptor.cssVars`.
- **Трансформация CSS:** `v-bind(color)` → `var(--<hash>-color)`; хеш включает id компонента, поэтому переменные разных компонентов не конфликтуют.
- **Генерация JS:** в `compileScript` добавляется `useCssVars((_ctx) => ({ "<hash>-color": _ctx.color }))`.
- **Рантайм:** `useCssVars` через `watchPostEffect` читает геттер и пишет значения `el.style.setProperty('--...', value)` на корневой `subTree`.
- **Ограничения:** у Fragment/Teleport нет единственного корня — нужен обход дерева или обёртка в один элемент; CSS-правила статичны, меняются только значения переменных.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A["style: v-bind(color)"] --> B["compiler-sfc"]
    B -->|"style compiler"| C["CSS переписан"]
    C --> D["color: var(--8fa3b2-color)"]
    B -->|"script compiler"| E["инъекция useCssVars"]
    E --> F["useCssVars: --8fa3b2-color = color.value"]
    F -->|"реактивность"| G["inline style на элементе"]
    D --> H["браузер применяет переменную"]
    G --> H
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/style/cssVars.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/style/cssVars.ts) — парсер регулярных выражений для поиска `v-bind` в стилях.
- [`packages/compiler-sfc/src/compileStyle.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileStyle.ts) — замена `v-bind` на `var()`.
- [`packages/runtime-dom/src/helpers/useCssVars.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/helpers/useCssVars.ts) — рантайм механизм реактивного обновления переменных в DOM.

## 4. Разбор реализации (Code Deep Dive)
Первый шаг — извлечь все вызовы `v-bind` из секций `<style>`. Это делается простым RegExp'ом, так как это намного быстрее парсинга AST CSS.

```typescript
// packages/compiler-sfc/src/style/cssVars.ts
const cssVarRE = /\bv-bind\(\s*(?:'([^']+)'|"([^"]+)"|([^'"][^)]*))\s*\)/g

export function parseCssVars(sfc: SFCDescriptor): string[] {
  const vars: string[] = []
  sfc.styles.forEach(style => {
    let match
    while ((match = cssVarRE.exec(style.content))) {
      // Сохраняем имя переменной: match[1] || match[2] || match[3]
      vars.push(match[1] || match[2] || match[3])
    }
  })
  return vars
}
```

Далее в генерируемом JavaScript коде компонента (в `compileScript`) внедряется хук `useCssVars`:

```javascript
// Скомпилированный setup()
import { useCssVars } from 'vue'

export default {
  setup(__props) {
    // Хеш состоит из ID компонента и имени переменной
    useCssVars((_ctx) => ({
      "v-123456-color": (_ctx.color)
    }))
    // ...
  }
}
```

Рантайм хук `useCssVars` использует `watchEffect` для изменения `style` корневого узла дерева (vnode):

```typescript
// packages/runtime-dom/src/helpers/useCssVars.ts
export function useCssVars(getter) {
  const instance = getCurrentInstance()
  watchPostEffect(() => {
    const vars = getter(instance.proxy)
    const el = instance.subTree.el // Корневой элемент компонента
    if (el && el.nodeType === 1) {
      for (const key in vars) {
        el.style.setProperty(`--${key}`, vars[key])
      }
    }
  })
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Hash Collisions**: Чтобы избежать конфликтов имен переменных между разными компонентами, имя CSS-переменной хешируется вместе с HMR ID компонента.
- **Teleport и Fragments**: Если у компонента несколько корневых узлов (Fragment) или используется `<Teleport>`, `useCssVars` не может применить инлайн-стиль к одному корневому элементу. В таких случаях Vue падает на резервный алгоритм и обходит (traverse) дерево DOM, чтобы применить стили к дочерним элементам, или требует обернуть шаблон в единый `<div>`.
- **CSS Cache**: Сами классы с `var()` компилируются и загружаются браузером один раз (статика), а меняются только значения переменных на корневом узле. Это в сотни раз производительнее CSS-in-JS решений, генерирующих новые классы при каждом рендере.

## Связанное

- [[SFC]] — канон темы
