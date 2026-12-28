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

# Обработка HTML Сущностей (Handling HTML Entities)

> Версия исходников · [Vue 3.5.47 · ast.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Точка входа:** `decodeHtml(rawText, asAttr)` вызывается из `parseText`/`parseAttribute` только при наличии `&`.
- **Алгоритм:** один проход с регуляркой `&(?:#x([0-9a-fA-F]+)|#([0-9]+)|([a-zA-Z0-9]+));?`; текст до совпадения копируется как есть, кодовая точка декодируется через `String.fromCodePoint` (не `fromCharCode` — нужны суррогатные пары).
- **Флаг `asAttr`:** в атрибутах именованная сущность без `;`, за которой идёт `=` или буквенно-цифровой символ, не декодируется — воспроизведение правила WHATWG, иначе поедут ссылки вида `?a=1&amp=2`.
- **Размер бандла:** полный словарь HTML5-сущностей в браузерный компилятор не кладут; `compiler-dom` содержит базовый набор, `compiler-sfc` (Node) — полный.
- **Зачем точность:** расхождение декодирования между SSR (Node) и клиентом даёт hydration mismatch.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Текст в шаблоне"] -->|"есть сущность"| B{"Тип сущности"}
    B -->|"числовая"| C["Числовой код"]
    C -->|"hex-форма"| D["Hex-декод"]
    C -->|"десятичная"| E["Decimal-декод"]
    B -->|"именованная"| F["Поиск в trie или map"]
    D --> G["Символ Unicode"]
    E --> G
    F --> G
    G --> H["Текст в AST-узле"]
```

## Ссылки на исходный код

- **Декодер:** [`packages/compiler-core/src/ast.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/ast.ts) (функция `decodeHtml`)
- **Словарь сущностей (Map/Trie):** В Vue 3 словарь именованных сущностей вынесен в отдельный инструмент или генерируется как константа для экономии бандла.

## Разбор реализации (Code Deep Dive)

Внутри функции парсинга текста `parseText` компилятор проверяет наличие символа `&`. Если он есть, вызывается декодер.

```typescript
// Упрощенная логика декодирования
export function decodeHtml(rawText: string, asAttr: boolean): string {
  let offset = 0
  const end = rawText.length
  let decodedText = ''

  while (offset < end) {
    const head = /&(?:#x([0-9a-fA-F]+)|#([0-9]+)|([a-zA-Z0-9]+));?/g.exec(
      rawText.slice(offset)
    )

    if (!head) {
      decodedText += rawText.slice(offset)
      break
    }

    // Добавляем обычный текст до сущности
    decodedText += rawText.slice(offset, offset + head.index)

    if (head[1]) {
      // Шестнадцатеричная (Hex)
      decodedText += String.fromCodePoint(parseInt(head[1], 16))
    } else if (head[2]) {
      // Десятичная (Decimal)
      decodedText += String.fromCodePoint(parseInt(head[2], 10))
    } else if (head[3]) {
      // Именованная (Named) - например, &amp;
      decodedText += decodeNamedEntity(head[3], asAttr)
    }

    offset += head.index + head[0].length
  }

  return decodedText
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Разница в декодировании атрибутов и обычного текста (`asAttr`):** Спецификация HTML имеет странный edge-case. Именованная сущность без точки с запятой (например, `&amp`) внутри атрибута *не декодируется*, если сразу за ней идет знак `=` или алифанумерический символ (чтобы не сломать ссылки вида `href="?a=1&amp=2"`). Флаг `asAttr` передается в декодер, чтобы включить это поведение. Vue строго следует спеке HTML5 (WHATWG), чтобы SSR-рендер Node.js и клиентский гидратированный DOM 100% совпадали, иначе произойдет ошибка Hydration Mismatch.
2. **Словарь именованных сущностей:** Полный словарь HTML5-сущностей огромен. Включать его в рантайм-компилятор (который шипается в браузер) слишком "дорого" по размеру бандла. Vue включает только базовый набор самых частых сущностей в `compiler-dom`, а для остальных полагается на нативные API браузера, если компилятор запущен в браузере. В Node.js-среде (`compiler-sfc`) используется более полная версия.
3. **`String.fromCodePoint` вместо `String.fromCharCode`:** Исторически JS использовал `fromCharCode`, но он не умеет работать с символами за пределами базовой многоязычной плоскости (BMP) (например, эмодзи). Vue использует `fromCodePoint`, чтобы корректно декодировать суррогатные пары (surrogate pairs).

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
