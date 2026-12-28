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

# State Machine Токенизатора (Tokenizer State Machine)

> Версия исходников · [Vue 3.5.47 · parser.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/parser.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Состояние в `ParserContext`:** `source` (остаток строки), `offset`, `line`, `column`, `inVPre`, `options.delimiters`; продвижение — `advanceBy(context, n)`, который срезает `source` и двигает курсор.
- **Цикл:** `parseChildren` — это `while (!isEnd(...))` с диспетчеризацией по первым символам: `{{` → `parseInterpolation`, `<!--` → `parseComment`, `</` → `parseTag(TagType.End)`, `/<letter` → `parseElement`, иначе `parseText`.
- **Режимы текста:** `TextModes` (`DATA`, `RCDATA`, `RAWTEXT`, `CDATA`) меняют набор распознаваемых конструкций: внутри `<script>`/`<style>` (`RAWTEXT`) `<div` — просто текст.
- **`inVPre`:** отключает интерполяции и разбор директив, содержимое копируется дословно.
- **Почему не RegExp:** один линейный проход без backtracking; вложенность и кавычки внутри выражений (`:id="a > b ? 'x' : 'y'"`) разбираются посимвольно.

## Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> Text
    Text --> TagOpen : "<"
    Text --> InterpolationOpen : "{{"

    TagOpen --> EndTagOpen : "/"
    TagOpen --> TagName : [a-zA-Z]
    TagOpen --> Comment : "!--"

    TagName --> TagName : [a-zA-Z0-9-]
    TagName --> BeforeAttributeName : " " (space)
    TagName --> SelfClosing : "/"
    TagName --> Text : ">"

    BeforeAttributeName --> AttributeName : [^ \t\r\n/>]
    AttributeName --> AfterAttributeName : "="
    AfterAttributeName --> AttributeValueDoubleQuoted : "\""
    AfterAttributeName --> AttributeValueSingleQuoted : "'"
    AfterAttributeName --> AttributeValueUnquoted : [^"']

    AttributeValueDoubleQuoted --> BeforeAttributeName : "\""
```

## Ссылки на исходный код

- **Парсер:** [`packages/compiler-core/src/parser.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/parser.ts) (функции `parseChildren`, `parseElement`, `parseTag`, `parseAttributes`)
- Vue не выносит токенизатор в отдельную сущность (как в некоторых компиляторах, где есть явные фазы Lexing -> Parsing). В Vue лексический анализ (чтение символов) и парсинг (построение AST) происходят **одновременно** в одном проходе.

## Разбор реализации (Code Deep Dive)

В основе лежит объект `ParserContext`, который держит текущее состояние курсора: строку шаблона, текущую позицию, строку/колонку для `loc`.

```typescript
// Упрощенная выдержка из compiler-core/src/parser.ts
function parseChildren(
  context: ParserContext,
  mode: TextModes,
  ancestors: ElementNode[]
): TemplateChildNode[] {
  const nodes: TemplateChildNode[] = []

  while (!isEnd(context, mode, ancestors)) {
    const s = context.source
    let node: TemplateChildNode | undefined = undefined

    if (mode === TextModes.DATA || mode === TextModes.RCDATA) {
      if (!context.inVPre && startsWith(s, context.options.delimiters[0])) {
        // Парсинг интерполяции {{ ... }}
        node = parseInterpolation(context, mode)
      } else if (mode === TextModes.DATA && s[0] === '<') {
        if (s[1] === '!') {
          if (startsWith(s, '<!--')) {
            node = parseComment(context) // Парсинг комментария
          }
        } else if (s[1] === '/') {
          // Парсинг закрывающего тега
          parseTag(context, TagType.End, parent)
          continue
        } else if (/[a-z]/i.test(s[1])) {
          // Парсинг открывающего тега (смена состояния на TagOpen)
          node = parseElement(context, ancestors)
        }
      }
    }

    if (!node) {
      // Если ни одно из условий тега/интерполяции не сработало — это просто текст
      node = parseText(context, mode)
    }

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) pushNode(nodes, node[i])
    } else {
      pushNode(nodes, node)
    }
  }

  return nodes
}
```

Функция `advanceBy(context, numberOfCharacters)` "съедает" символы из `context.source` и сдвигает позицию.

## Оптимизации и Edge Cases (Подводные камни)

1. **TextModes (Режимы текста):** Парсер поддерживает режимы HTML-спецификации: `DATA`, `RCDATA` (например, внутри `<textarea>`), `RAWTEXT` (`<style>`, `<script>`) и `CDATA`. В зависимости от `TextModes` меняется поведение конечного автомата (например, внутри `<script>` тег `<div` воспринимается просто как текст, а не как начало `TagOpen`).
2. **`v-pre` оптимизация:** Флаг `context.inVPre` отключает попытки парсера найти интерполяции `{{ }}` и Vue-директивы. Это моментально переводит State Machine в более "тупой" и быстрый режим, экономя такты CPU для больших статических блоков кода.
3. **Однопроходный парсинг (Single-pass parsing):** Объединение фаз токенизации и построения AST означает, что не создается огромный промежуточный массив токенов (как в архитектурах с явным Lexer-ом). Это значительно снижает объем выделяемой памяти (GC pressure), что критически важно при компиляции больших SFC в браузере (например, в Vite/Rollup).

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
