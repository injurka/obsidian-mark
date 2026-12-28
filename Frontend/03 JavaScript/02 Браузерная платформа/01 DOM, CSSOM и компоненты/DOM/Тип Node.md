# Node, Element и пробелы в разметке

Между двумя элементами могут находиться текстовые узлы. Когда шаблон форматируют с отступами, `firstChild` иногда указывает на перевод строки. Для перехода к первому тегу удобнее `firstElementChild`.

```js
const list = document.createElement('ul')
list.innerHTML = '\n  <li>Рюкзак</li>\n  <!-- конец -->'
console.log(list.childNodes.length)       // 4
console.log(list.children.length)         // 1
console.log(list.firstChild.nodeType)     // 3
console.log(list.firstElementChild.tagName) // LI
```

```mermaid
flowchart TD
  U["ul · Element"] --> T["Text · перевод строки и пробелы"]
  U --> L["li · Element"]
  L --> V["Text · Рюкзак"]
  U --> W["Text · перевод строки и пробелы"]
  U --> C["Comment · конец"]
```

Обе коллекции здесь живые. Если удалять узлы во время прохода по индексам, следующий элемент может сместиться на текущее место. Для фиксированного списка возьмите `Array.from(list.childNodes)`. Для очистки всего списка подходит `list.replaceChildren()`.

| Узел | Когда нужен |
|---|---|
| [[Тип Document]] и [[Тип DocumentType]] | Начало документа и режим совместимости |
| [[Тип Element]] и [[Тип Attr]] | Структура и атрибуты элемента |
| [[Тип Text]] и [[Тип Comment]] | Содержимое и служебные пометки |
| [[Тип DocumentFragment]] | Сборка нескольких узлов до вставки |
| [[Тип CDATASection]] | Текст в XML |

[[Иерархия узлов]] · [[HTMLCollection и NodeList]] · [MDN · nodeType](https://developer.mozilla.org/en-US/docs/Web/API/Node/nodeType)
