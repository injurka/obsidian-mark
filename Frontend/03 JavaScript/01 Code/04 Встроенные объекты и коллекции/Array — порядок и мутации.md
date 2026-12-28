# Array — порядок и мутации

Два компонента получили один массив цен. Один сортирует таблицу, другой показывает исходный порядок поставщика. Если первый компонент вызывает `sort`, порядок меняется у обоих.

```js
const prices = [80, 9, 100]
const numeric = (a, b) => a - b
console.log(prices.toSorted())        // [100, 80, 9]
console.log(prices.toSorted(numeric)) // [9, 80, 100]
console.log(prices)                   // [80, 9, 100]
console.log(prices.at(-1))            // 100
```

Без компаратора элементы сортируются по строковому представлению. Компаратор задаёт порядок знаком результата. Ноль означает одинаковую позицию по критерию, и стабильная сортировка сохраняет предыдущий порядок таких элементов. `(a, b) => a > b` возвращает только false или true, поэтому не выражает все три исхода.

| Действие | Меняет массив | Возвращаемое значение |
|---|---|---|
| `sort(compare)`, `reverse()` | Да | Тот же массив |
| `toSorted(compare)`, `toReversed()` | Нет | Копия с новым порядком |
| `slice(start, end)` | Нет | Часть до end, не включая его |
| `splice(start, count, ...values)` | Да | Массив удалённых элементов |
| `toSpliced(start, count, ...values)` | Нет | Полный новый массив после правки |
| `with(index, value)` | Нет | Копия с одной заменой |
| `push`, `unshift` | Да | Новая длина |
| `pop`, `shift` | Да | Удалённое значение или undefined |

## Одна правка и два разных результата

```js
const sizes = ['S', 'M', 'L']
console.log(sizes.slice(1, 2))             // ['M']
console.log(sizes.toSpliced(1, 1, 'XL'))   // ['S', 'XL', 'L']
console.log(sizes.with(-1, 'XL'))          // ['S', 'M', 'XL']
console.log(sizes.splice(1, 1, 'XL'))      // ['M']
console.log(sizes)                         // ['S', 'XL', 'L']
```

Если `findIndex` вернул `-1`, вызов `splice(-1, 1)` удалит последний товар. До изменения проверьте `index >= 0`. Для чтения за границами `at` вернёт `undefined`, а `with` при недопустимом индексе выбросит `RangeError`.

## Сортировка названий

Для пользовательских имён пригодится `const collator = new Intl.Collator('ru', { numeric: true })`. Вызов `['Ряд 10', 'Ряд 2'].toSorted(collator.compare)` начнёт с «Ряд 2». Для старого окружения можно скопировать плотный массив через `[...items]` и отсортировать копию. Элементы-объекты останутся общими.

[[Intl]] · [[Поверхностное и глубокое копирование]] · [[Методы JavaScript по задачам]] · [MDN · sort](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort)
