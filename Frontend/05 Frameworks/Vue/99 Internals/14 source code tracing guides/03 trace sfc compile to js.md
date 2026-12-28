---
type: internal
tags:
  - vue/internals
  - vue/internals/tracing
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Трассировка компиляции SFC в JS

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · parse.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- `parse()` возвращает `SFCDescriptor` (`source`, `filename`, `template`, `script`, `scriptSetup`, `styles`, `customBlocks`) — блоки извлекаются без компиляции.
- `compileScript` парсит `<script setup>` через Babel, строит `bindingMetadata` (что `ref`, что `props`, что setup-константа) и разворачивает макросы: `defineProps<{msg: string}>()` → runtime-объект props.
- `compile(template)` = `baseParse` → `transform(ast, { nodeTransforms: [transformElement, transformText] })` → `generate`; трансформации ставят `PatchFlags` динамическим узлам и `hoist` статике.
- Block Tree: рендер-функция возвращает плоский `dynamicChildren`; повторный patch идёт O(D) по динамическим узлам, статика не обходится.
- Порядок критичен: `bindingMetadata` из скрипта передаётся в компиляцию шаблона — от него зависит генерация доступа (`.value`, `$setup`, `_ctx`).

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A["SFC Source String"] --> B["Parse SFC"]
    B --> C{SFC Descriptor}
    C -->|"template"| D["Parse Template to AST"]
    C -->|"script setup"| E["Compile Script Context"]
    D --> F["Transform AST"]
    E -->|"Inject Bindings (ref, props)"| F
    F --> G["Generate Code"]
    G --> H["Final JS Module"]
    H --> I["export default { render, setup }"]
```

## 3. Ссылки на исходный код (Source Code References)
- SFC Парсер: [`packages/compiler-sfc/src/parse.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts)
- Компиляция `script setup`: [`packages/compiler-sfc/src/compileScript.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileScript.ts)
- Компиляция шаблона (Core): [`packages/compiler-core/src/compile.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/compile.ts)
- Генерация кода: [`packages/compiler-core/src/codegen.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/codegen.ts)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Когда сборщик (например, `vite-plugin-vue`) встречает файл `.vue`, он сначала вызывает `parse`:

```typescript
// packages/compiler-sfc/src/parse.ts
export function parse(source: string, options: SFCParseOptions = {}): SFCParseResult {
  const compiler = options.compiler || baseCompiler
  // Создание базового дескриптора (извлечение блоков <template>, <script>, <style>)
  const descriptor: SFCDescriptor = {
    source,
    filename: options.filename || 'anonymous.vue',
    template: null,
    script: null,
    scriptSetup: null,
    styles: [],
    customBlocks: []
  }
  // ... логика парсинга HTML-подобной структуры
  return { descriptor, errors: [] }
}
```
Затем компилируется `<script setup>`. Компилятор анализирует TS/JS код для определения привязок (bindings):
```typescript
// packages/compiler-sfc/src/compileScript.ts
export function compileScript(sfc: SFCDescriptor, options: SFCScriptCompileOptions): SFCScriptBlock {
  // Использование Babel (или SWC в новых экспериментах) для парсинга JS
  const scriptAst = babelParse(sfc.scriptSetup.content)
  const bindingMetadata = analyzeBindings(scriptAst)
  // bindingMetadata знает, что `const count = ref(0)` — это реактивная переменная

  // Возвращается скомпилированный код, где макросы (defineProps) заменены на реальный JS
}
```
Наконец, шаблон компилируется в рендер-функцию, учитывая `bindingMetadata` для правильной генерации доступа (например, без `.value`):
```typescript
// packages/compiler-core/src/compile.ts
export function compile(template: string, options: CompilerOptions): CodegenResult {
  const ast = baseParse(template, options)
  // Трансформации: подъем статики, создание Block Tree, оптимизация слотов
  transform(ast, {
    ...options,
    nodeTransforms: [transformElement, transformText],
    // ...
  })
  // Генерация JS-строки
  return generate(ast, options)
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Block Tree & PatchFlags:** Это главная инновация Vue 3. При трансформации AST компилятор помечает динамические узлы битовыми флагами (например, `PatchFlags.TEXT = 1`, `PatchFlags.CLASS = 2`). Статические узлы "поднимаются" (hoisted) из рендер-функции. Рендер-функция генерирует "Блок" (обычно корень шаблона или `v-if`/`v-for`), который содержит плоский массив (flattened array) только динамических узлов. При ре-рендере Vue обходит только этот плоский массив, полностью пропуская статичные части DOM (алгоритм O(динамических узлов) вместо O(всех узлов шаблона)).
- **Парсинг макросов `defineProps`:** В `script setup` `defineProps` не является реальной JS-функцией. Во время компиляции скрипта AST-парсер извлекает типы (TypeScript) из `defineProps<{ msg: string }>()` и преобразует их в объект `props` времени выполнения (`{ msg: { type: String, required: true } }`). Это сложный мост между миром типов TS и миром рантайма JS.
