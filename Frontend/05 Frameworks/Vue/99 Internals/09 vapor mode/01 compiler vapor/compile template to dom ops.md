---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-13
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# 01 Compiler Vapor: Compile Template to DOM Ops

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Вход codegen — `RootIRNode`**: обход идёт по секциям `template`, `operation`, `effect`, а не по дереву AST.
- **Эмиссия операций** в порядке IR: `insert`, `prepend`, `setText`, `setProp`, `delegate` — по инструкции на узел или биндинг.
- **Захват значений:** `_ctx.*` читается только внутри колбэков `_renderEffect`, поэтому внешние зависимости не протекают в тело функции.
- **Адресация узлов** — локальные `n0`, `n1`… из путей навигации IR; объектов VNode в сгенерированном коде нет.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant AST as Template AST
    participant Trans as IR Transformer
    participant Gen as Vapor Codegen
    participant JS as Output JS

    AST->>Trans: Walk nodes
    Trans->>Trans: Find static HTML
    Trans->>Trans: Identify dynamic bindings
    Trans-->>Gen: RootIRNode
    
    Gen->>Gen: 1. Generate `template('<html>')`
    Gen->>Gen: 2. Generate DOM traversal (`children`)
    Gen->>Gen: 3. Generate `renderEffect` blocks
    
    Gen-->>JS: Final JS code string
```

## Списки исходного кода (Source Code References)

- `packages/compiler-vapor/src/generate.ts` — Главный оркестратор кодогенерации Vapor.
- `packages/compiler-vapor/src/generators/template.ts` — Генерация статических HTML шаблонов.
- `packages/compiler-vapor/src/generators/text.ts` — Генерация операций обновления текста.

## Разбор реализации (Code Deep Dive)

В кодогенерации мы берем `RootIRNode` и проходим по его секциям: `template`, `operation`, `effect`.

```typescript
// packages/compiler-vapor/src/generate.ts (псевдокод)

export function generate(ir: RootIRNode, options: CodegenOptions) {
  const context = createCodegenContext(options)
  const { push } = context
  
  // 1. Генерация статических шаблонов на уровне модуля (Hoisting)
  for (const tmpl of ir.template) {
    push(`const t${tmpl.id} = _template(${JSON.stringify(tmpl.html)})\n`)
  }

  push(`export function render(_ctx) {\n`)
  
  // 2. Инициализация ссылок на узлы (клонирование)
  push(`  const n0 = t0()\n`)
  
  // 3. Навигация к динамическим узлам
  for (const dynamic of ir.dynamic) {
    // Генерирует: const n1 = _children(n0, 0, 2)
    push(`  const n${dynamic.id} = _children(n0, ${dynamic.path.join(', ')})\n`)
  }
  
  // 4. Генерация эффектов (реактивность)
  for (const effect of ir.effect) {
    push(`  _renderEffect(() => {\n`)
    // Вызов специфичного генератора в зависимости от типа операции (setText, setAttr и т.д.)
    generateEffectOperation(effect, context) 
    push(`  })\n`)
  }
  
  push(`  return n0\n`)
  push(`}`)
  
  return context.code
}
```

Код получается максимально "плоским". Все зависимости от внешних переменных (`_ctx.someRef`) оказываются захвачены внутри коллбэков `_renderEffect`.

## Оптимизации и Edge Cases (Подводные камни)

1. **Block Scoping для v-if / v-for:** В случае структурных директив (как `v-if` или `v-for`), кодогенератор не может просто использовать один плоский `renderEffect`. Он генерирует вызовы `createIf` и `createFor`, которые создают вложенные скоупы реактивности и управляют монтированием/размонтированием фрагментов DOM, опираясь на якоря (comment nodes `<!--v-if-->`).
2. **Дедупликация путей:** Если у нас есть динамические элементы `div > span` и `div > p`, компилятор выстраивает навигацию так, чтобы переиспользовать уже найденные узлы, избегая избыточного обхода DOM с корня.
3. **Размер кода:** Несмотря на то, что императивный код длиннее декларативного VDOM, отсутствие VDOM-рантайма с лихвой окупает этот объем для большинства приложений. Для гигантских шаблонов применяются техники компрессии путей (навигация массивами `[0, 1, 0]`).

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
