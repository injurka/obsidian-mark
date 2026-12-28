# Boolean и условия в интерфейсе

Параметр `?compact=false` приходит из URL строкой. Даже если внутри написано «false», непустая строка даёт `true` при преобразовании. Сначала договоритесь, какие значения разрешены, затем разберите их явно.

```js
const params = new URLSearchParams('?compact=false&count=0')
const raw = params.get('compact')
console.log(Boolean(raw), raw === 'true') // true false
console.log(params.has('count'), Number(params.get('count'))) // true 0
```

| Выражение | Результат | Почему |
|---|---|---|
| `Boolean('')`, `Boolean(0)`, `Boolean(-0)`, `Boolean(0n)` | false | Пустая строка и нули |
| `Boolean(false)`, `Boolean(null)`, `Boolean(undefined)`, `Boolean(NaN)` | false | Остальные ложные примитивы |
| `Boolean(' ')`, `Boolean('0')` | true | Обе строки непусты |
| `Boolean([])`, `Boolean({})`, `Boolean(new Boolean(false))` | true | Объекты, включая обёртку |

У браузеров есть историческое исключение `document.all`. Для проверки пустоты массива используйте `items.length === 0`. Когда числовой ноль означает «отключить таймер», сохраните его через `delay ?? 1000`. Оператор `||` подставил бы секунду.

[[Объекты-оболочки]] · [[Операторы присваивания]] · [MDN · Falsy](https://developer.mozilla.org/en-US/docs/Glossary/Falsy)
