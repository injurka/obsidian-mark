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

# 01 Compiler Vapor: Static HTML Hoisting

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Статика сворачивается в HTML-строку** ещё на компиляции и выносится в `_template(...)`: на модуль создаётся один `HTMLTemplateElement`.
- **Инстанс** получает DOM одним `cloneNode(true)` — парсинг делает браузерный парсер на C++, а не последовательность `createElement`/`setAttribute`/`appendChild` из JS.
- **Мотив:** каждый вызов DOM-метода пересекает JS↔C++ boundary; один `cloneNode` заменяет N таких переходов.
- **Отличие от VDOM-hoisting:** там хостится константный VNode, здесь — строка/шаблон, а узлы создаются только клонированием.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[SFC Template] -->|Компилятор находит<br/>статические поддеревья| B(HTML String)
    
    subgraph Module Scope["Module Load Time (Once)"]
        B -->|const t0 = template '...'| C{Browser HTML Parser}
        C --> D["<template> (in memory)"]
    end
    
    subgraph Component Setup["Component Render (N times)"]
        D -->|"node.cloneNode(true)"| E[Real DOM Node]
        E --> F[Inject to Document]
    end
```

## Списки исходного кода (Source Code References)

- `packages/compiler-vapor/src/transforms/transformElement.ts` — Определение статических элементов при обходе AST.
- `packages/compiler-vapor/src/generators/template.ts` — Генерация вызова `_template()`.
- `packages/runtime-vapor/src/dom/template.ts` — Реализация функции `template()` в рантайме.

## Разбор реализации (Code Deep Dive)

На этапе компиляции, если элемент не содержит динамических биндингов, он склеивается в строку:

```typescript
// Компилятор сгенерирует в JS модуле:
import { template as _template } from 'vue/vapor'

// Это выполнится один раз при парсинге JS файла (Hoisting на уровень модуля)
const t0 = _template('<div class="wrapper"><span class="static">Hello</span></div>')
```

В рантайме функция `_template` реализована с максимальным упором на производительность:

```typescript
// packages/runtime-vapor/src/dom/template.ts (упрощенно)
export function template(html: string): () => ChildNode[] {
  let node: DocumentFragment | null = null;
  
  const create = () => {
    // Ленивая инициализация (Lazy init)
    if (!node) {
      const t = document.createElement('template')
      t.innerHTML = html
      node = t.content
    }
    // Клонирование на уровне нативного кода (глубокое, true)
    return node.cloneNode(true).childNodes
  }
  
  return create
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Отсутствие SVG в innerHTML:** При использовании `innerHTML` для парсинга, браузер интерпретирует теги в контексте HTML. Если мы парсим строку `<circle cx="50" .../>`, браузер может не понять, что это SVG namespace, если корневой тег не `<svg>`. Поэтому Vapor компилятор использует специальную версию функции `_template` (например, `_templateSvg`), которая учитывает namespace.
2. **Ограничения клонирования:** Свойства, установленные через JS-объект (например, кастомные property на DOM-узле, которых нет в атрибутах), не клонируются через `cloneNode`. В Vapor это не проблема, так как статический хоистинг применяется только к чистым HTML-структурам. Все динамические prop/attr устанавливаются через `renderEffect` уже после клонирования.
3. **Lazy Initialization:** Заметьте, что `innerHTML` парсится только при **первом вызове** функции, возвращаемой `_template()`. Это спасает Time To Interactive (TTI) приложения: если компонент зарегистрирован, но еще не отрендерен (например, скрыт за `v-if`), браузер не тратит время на парсинг его статических шаблонов.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
