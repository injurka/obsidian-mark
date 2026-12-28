# Методы строк и Unicode

Поле поиска получает `"  Café   28 Л "` из буфера обмена. Две записи одного видимого символа могут иметь разные последовательности кодовых точек. Отдельно храните текст для показа и ключ для сопоставления.

```js
function searchKey(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru')
}
console.log(searchKey('  Cafe\u0301   28 Л ')) // café 28 л
console.log(searchKey('Café').includes('café')) // true
```

NFC объединяет канонически эквивалентные представления. При этом `е` и `ё` остаются разными буквами. Решение считать их одинаковыми зависит от продукта. Для идентификаторов с точным сравнением подобное преобразование может оказаться ошибкой.

## Что именно считается длиной

```js
const s = '🏕️'
console.log(s.length) // 3 кодовые единицы UTF-16
console.log([...s].length) // 2 кодовые точки
const parts = new Intl.Segmenter('ru', { granularity: 'grapheme' })
console.log([...parts.segment(s)].length) // 1 графема
```

`slice` работает с индексами UTF-16. Разрезание на фиксированной позиции может разделить суррогатную пару или составной символ. Для обрезки подписи по видимым символам сегментируйте строку на графемы.

## Разбор маркировки

```js
const label = 'SKU-28 / SKU-35'
console.log(label.split(' / ')) // ['SKU-28', 'SKU-35']
console.log(label.replaceAll('SKU-', 'арт. ')) // арт. 28 / арт. 35
const ids = [...label.matchAll(/SKU-(\d+)/g)].map(m => m[1])
console.log(ids) // ['28', '35']
console.log(label.startsWith('SKU-'), label.endsWith('35')) // true true
```

Строки неизменяемы. Результат замены нужно сохранить. При передаче регулярного выражения в `matchAll` или `replaceAll` нужен глобальный флаг `g`. Для буквального поиска пользовательской строки проще передать строку. Если текст замены тоже вводит пользователь и нужно исключить специальные подстановки, передайте функцию `() => replacement`.

[[String]] · [[RegExp]] · [[Intl]] · [MDN · matchAll](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/matchAll)
