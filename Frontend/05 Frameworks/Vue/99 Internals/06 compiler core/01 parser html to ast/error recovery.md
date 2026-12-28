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

# Восстановление после ошибок (Error Recovery)

> Версия исходников · [Vue 3.5.47 · parser.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/parser.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Стек предков:** `parseChildren(context, mode, ancestors)` останавливается, когда `isEnd` находит в `ancestors` тег, совпадающий с текущим `</…>`; поиск идёт с конца массива — ближайший предок вероятнее.
- **Незакрытый тег:** если после выхода из `parseChildren` источник не начинается с `</tag`, эмитится `X_MISSING_END_TAG`, но элемент всё равно попадает в AST.
- **Осиротевший закрывающий тег:** при отсутствии совпадения в стеке — `X_INVALID_END_TAG`, символы съедаются через `advanceBy`, парсинг продолжается.
- **Сравнение без аллокаций:** `startsWithIgnoreAsciiCase` вместо `toLowerCase()` — новые строки в горячем цикле не создаются.
- **Диагностика не фатальна:** ошибки копятся в `context.errors`/`onError`, AST возвращается частично валидным — это требование IDE-сценария (Volar).

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Parse Tag: div] --> B[Push 'div' to Ancestors Stack]
    B --> C[Parse Children]
    C --> D{Encounter unexpected end or unclosed tag?}
    D -- Yes --> E[Error Recovery Phase]
    D -- No --> F[Pop 'div' from Ancestors Stack]

    subgraph Error Recovery
    E --> G[Emit Parser Error Warning]
    G --> H[Check Ancestors Stack for matching tags]
    H --> I{Found matching parent?}
    I -- Yes --> J[Auto-close intermediate unclosed tags]
    I -- No --> K[Ignore rogue closing tag / Treat as text]
    end
```

## Ссылки на исходный код

- **Логика проверки конца парсинга узла:** [`packages/compiler-core/src/parser.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/parser.ts) (функция `isEnd`)
- **Коды ошибок:** [`packages/compiler-core/src/errors.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/errors.ts) (например, `ErrorCodes.MISSING_END_TAG`)

## Разбор реализации (Code Deep Dive)

В процессе парсинга (в функции `parseChildren`) парсер передает массив `ancestors` (предков). Функция `isEnd` постоянно проверяет этот стек, чтобы понять, не нужно ли досрочно прекратить парсинг детей.

```typescript
// Упрощенная выдержка из compiler-core/src/parser.ts

function isEnd(
  context: ParserContext,
  mode: TextModes,
  ancestors: ElementNode[]
): boolean {
  const s = context.source

  switch (mode) {
    case TextModes.DATA:
      if (startsWith(s, '</')) {
        // Проверяем, соответствует ли закрывающий тег какому-либо предку в стеке
        for (let i = ancestors.length - 1; i >= 0; --i) {
          if (startsWithIgnoreAsciiCase(s, `</${ancestors[i].tag}`)) {
            return true // Нашли предка! Завершаем парсинг текущих детей.
          }
        }
      }
      break
    // ... другие режимы
  }
  return !s // Если строка пустая - конец
}
```

Если `isEnd` возвращает `true` из-за того, что найден родительский закрывающий тег *выше* по стеку, парсер прервет текущий цикл `while` в `parseChildren`. Текущий открытый тег останется без явного закрывающего тега, и компилятор сгенерирует событие ошибки `MISSING_END_TAG`.

```typescript
// Там же, в parseElement после парсинга детей:
if (startsWithIgnoreAsciiCase(context.source, `</${element.tag}`)) {
  parseTag(context, TagType.End, parent)
} else {
  // Ошибка! Тег не был закрыт.
  emitError(context, ErrorCodes.X_MISSING_END_TAG, 0, element.loc.start)
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Backwards Scan (Поиск с конца):** В функции `isEnd` поиск по массиву `ancestors` идет с конца (`i = ancestors.length - 1`). Это оптимизация под типичный сценарий: скорее всего, закрывающий тег, который мы встретили, относится к непосредственному родителю или "дедушке", а не к корневому элементу.
2. **Игнорирование регистра (Case Insensitivity):** HTML нечувствителен к регистру для имен тегов. Vue использует оптимизированную функцию `startsWithIgnoreAsciiCase` вместо приведения всей строки к `toLowerCase()` перед сравнением, что экономит память (не создаются новые строки).
3. **Восстановление "осиротевших" закрывающих тегов:** Если парсер встречает `</div>`, но в стеке `ancestors` нет `div`, он не падает. Он выбрасывает `ErrorCodes.X_INVALID_END_TAG` и просто пропускает (consume) эти символы, продолжая работу. Это гарантирует, что редактор кода или IDE, использующая этот компилятор под капотом (через Volar/Vue Language Server), все равно получит частично рабочее AST для автокомплита и подсветки.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
