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

# Parsing SFC Blocks

> Версия исходников · [Vue 3.5.47 · parse.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Один проход:** `parse(source)` вызывает `compiler.parse` с `isNativeTag: () => true`, `isPreTag: () => true` и `getTextMode → TextModes.RAWTEXT` — внутренности блоков не парсятся.
- **Разбор верхнего уровня:** `ast.children` фильтруется по `NodeTypes.ELEMENT` и раскладывается по `descriptor` через `createBlock(node, source)`; `script` с атрибутом `setup` уходит в `scriptSetup`, а не в `script`.
- **`createBlock`** сохраняет `content`, `attrs`, `loc` (start/end в исходном файле) — из этого потом строятся source maps.
- **`pad: 'space' | 'line'`** добавляет пустые строки, чтобы номера строк в извлечённом блоке совпадали с `.vue`-файлом.
- **Ограничение RAWTEXT:** `</script>` внутри строки скрипта обрывает блок — отсюда требование экранировать последовательность.

## 2. Визуализация (Mermaid)
```mermaid
stateDiagram-v2
    [*] --> Text
    Text --> TagOpen : "<"
    TagOpen --> TagName : "script | style | template"
    TagName --> TagAttributes : " " (space)
    TagAttributes --> BlockContent : ">"
    BlockContent --> BlockContent : Read Chars
    BlockContent --> TagClose : "</"
    TagClose --> Text : ">" (if matches TagName)
    Text --> [*] : EOF
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/parse.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts) — главный модуль парсинга.
- [`packages/compiler-core/src/parser.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/parser.ts) — базовый HTML-парсер, из которого переиспользуются некоторые утилиты.

## 4. Разбор реализации (Code Deep Dive)
Функция `parse` создает `SFCDescriptor`. Парсинг происходит за один проход по строке (O(n) сложность).

```typescript
export function parse(
  source: string,
  options: SFCParseOptions = {}
): SFCParseResult {
  const { sourceMap, filename, sourceRoot, pad, compilerParseOptions } = options

  // Используется базовый компилятор Vue для парсинга тегов верхнего уровня
  const ast = compiler.parse(source, {
    ...compilerParseOptions,
    isNativeTag: () => true,
    isPreTag: () => true,
    getTextMode: ({ tag, attrs }) => {
      // Все содержимое блоков трактуется как RAW TEXT, мы не парсим внутренний HTML на этом этапе!
      return TextModes.RAWTEXT
    }
  })

  const descriptor: SFCDescriptor = {
    filename,
    source,
    template: null,
    script: null,
    scriptSetup: null,
    styles: [],
    customBlocks: [],
    // ...
  }

  // Распределение узлов AST по блокам дескриптора
  ast.children.forEach(node => {
    if (node.type === NodeTypes.ELEMENT) {
      switch (node.tag) {
        case 'template':
          descriptor.template = createBlock(node, source) as SFCTemplateBlock
          break
        case 'script':
          if (node.props.some(p => p.name === 'setup')) {
            descriptor.scriptSetup = createBlock(node, source) as SFCScriptBlock
          } else {
            descriptor.script = createBlock(node, source) as SFCScriptBlock
          }
          break
        case 'style':
          descriptor.styles.push(createBlock(node, source) as SFCStyleBlock)
          break
        default:
          descriptor.customBlocks.push(createBlock(node, source))
      }
    }
  })

  return { descriptor, errors: [] }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Source Maps**: Одна из самых сложных задач при парсинге блоков — корректная генерация Source Maps. При извлечении блоков парсер сохраняет начальные и конечные позиции (loc) в исходном файле. Если применяется паддинг (опция `pad: 'space' | 'line'`), пустые строки сохраняются, чтобы номера строк в скриптах совпадали с исходным `.vue` файлом, что ускоряет работу линтеров и сборщиков (без необходимости сложных преобразований Source Map).
- **TextMode.RAWTEXT**: Парсер намеренно игнорирует любой синтаксис внутри скриптов или стилей. Если внутри скрипта есть строка с символами `</script>`, парсер может сломаться. Vue использует эвристики и заставляет экранировать `<\/script>` в строках внутри `<script>`.

## Связанное

- [[SFC]] — канон темы
