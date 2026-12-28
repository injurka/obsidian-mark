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

# Babel AST Integration in `<script setup>`

> Версия исходников · [Vue 3.5.47 · compileScript.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileScript.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Парсинг:** `babelParse(scriptSetupSource, { sourceType: 'module', plugins: ['typescript', 'jsx', ...] })`, обход только `program.body` (top-level), без полного traversal.
- **Реестр биндингов:** `bindings: Record<string, BindingTypes>`; `let` → `SETUP_LET`, `const` → `SETUP_CONST`, импорты и макросы (`ref`, `computed`) дают ref-типы (`SETUP_REF` и родственные).
- **Выход:** `MagicString` делает точечные `overwrite`/`append`/`prepend` по `start`/`end` узлов, а не регенерацию AST — форматирование пользователя сохраняется, скорость выше.
- **Хвост функции:** генерируется `export default { setup(__props, { expose }) { ... return { ...bindings } } }`; список возвращаемых имён определяется по `bindings`.
- **Потребитель:** типы биндингов уходят в `compileTemplate` — от них зависит, дописывать ли `.value` (для `SETUP_REF` — нет).

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A["Raw `<script setup>` String"] --> B["@babel/parser"]
    B --> C{Babel AST Node List}
    C -->|"ImportDeclaration"| D["Imports Set"]
    C -->|"VariableDeclaration"| E["Top-Level Bindings Set"]
    C -->|"ExpressionStatement"| F["Macros: defineProps/Emits"]

    D & E & F --> G["AST Transformation"]
    G --> H["Code Generator / MagicString"]
    H --> I["Standard `setup()` Component Object"]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/compileScript.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileScript.ts) — основная точка входа.
- [`packages/compiler-sfc/src/script/analyzeScriptBindings.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/analyzeScriptBindings.ts) — извлечение биндингов из AST.
- [`packages/compiler-sfc/src/script/context.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/context.ts) — `ScriptCompileContext` обертка для манипуляций с AST и MagicString.

## 4. Разбор реализации (Code Deep Dive)
Внутри `compileScript` исходный код скармливается Бабелю. Мы используем плагины для TypeScript и JSX.

```typescript
// packages/compiler-sfc/src/compileScript.ts
import { parse as babelParse } from '@babel/parser'
import MagicString from 'magic-string'

const ast = babelParse(scriptSetupSource, {
  sourceType: 'module',
  plugins: [
    'typescript',
    'jsx',
    // ...
  ]
}).program.body

const s = new MagicString(scriptSetupSource)
const bindings: Record<string, BindingTypes> = {}

// Проходим по AST верхнего уровня (без глубокого обхода)
for (const node of ast) {
  if (node.type === 'VariableDeclaration') {
    for (const decl of node.declarations) {
      if (decl.id.type === 'Identifier') {
        const isLetOrConst = node.kind === 'let' || node.kind === 'const'
        // Регистрация биндинга
        bindings[decl.id.name] = isLetOrConst
          ? BindingTypes.SETUP_LET
          : BindingTypes.SETUP_CONST
      }
    }
  } else if (node.type === 'ImportDeclaration') {
    // Регистрация импортов
  }
}

// Генерация выходного кода с помощью MagicString
s.prepend(`export default {\n  setup(__props, { expose }) {\n`)
s.append(`\n  return { ...bindings }\n  }\n}`)
```
Типы биндингов (`BindingTypes`) передаются в `compileTemplate`. Если переменная является `SETUP_REF` (например, обернута в макрос `$()`), компилятор шаблона не будет добавлять `.value` автоматически, в отличие от обычного `ref`.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Top-Level Only**: Для ускорения компилятору не нужно обходить все дерево AST (полный AST Traversal). Ему достаточно проверить узлы только первого (верхнего) уровня `program.body`. Это делает компиляцию `<script setup>` невероятно быстрой по сравнению с полноценными сборщиками.
- **MagicString**: Вместо полной генерации кода из модифицированного AST (через `@babel/generator`), Vue использует `MagicString`. Инструмент позволяет делать срезы и склейки оригинальной строки (substring replacements) на основе `start` и `end` позиций узлов AST. Это сохраняет исходное форматирование пользователя и работает на порядки быстрее.

## Связанное

- [[SFC]] — канон темы
