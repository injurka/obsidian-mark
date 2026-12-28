# Array — выбор и преобразование

Один экран показывает товары в наличии и подсвечивает первую позицию с низким остатком. Для списка важны все совпадения, для предупреждения достаточно одного.

```js
const items = [
  { id: 1, name: 'Рюкзак', stock: 2, tags: ['спорт', 'город'] },
  { id: 2, name: 'Чехол', stock: 0, tags: ['дождь'] },
  { id: 3, name: 'Фляга', stock: 1, tags: ['спорт'] }
]

const available = items.filter(p => p.stock > 0)
console.log(available.map(p => p.name))       // ['Рюкзак', 'Фляга']
console.log(available.flatMap(p => p.tags))   // ['спорт', 'город', 'спорт']
console.log(items.find(p => p.stock === 1)?.id) // 3
console.log(items.findIndex(p => p.id === 8))  // -1
console.log(items.findLast(p => p.stock > 0)?.name) // Фляга
```

## Сколько элементов получится

`map` сохраняет длину. `filter` выбирает от нуля до всех элементов. `flatMap` превращает каждый результат-массив в последовательность на один уровень. Возврат `[]` удаляет позицию, возврат `[a, b]` добавляет две. Для уникальных тегов оберните результат в `new Set(...)`.

Новый массив всё ещё хранит ссылки на товары. Выражение `available[0].stock--` меняет объект в исходном каталоге. Чтобы сформировать независимое новое значение остатка, верните копию нужного объекта через `{ ...p, stock: p.stock - 1 }`.

## Логические проверки

| Выражение | Результат | Причина |
|---|---|---|
| `items.some(p => p.stock === 0)` | true | Достаточно чехла |
| `items.every(p => p.stock > 0)` | false | Есть контрпример |
| `[].some(Boolean)` | false | Нет совпадения |
| `[].every(Boolean)` | true | Нет контрпримера |
| `[NaN].includes(NaN)` | true | Сравнение SameValueZero |

Для кнопки оплаты обычно нужны обе проверки — `cart.length > 0 && cart.every(p => p.stock > 0)`. Метод `some` ожидает синхронный предикат. Если передать `async`, объект Promise окажется истинным даже при будущем результате false.

## Пропуски и индекс

```js
const sparse = [, 1]
console.log(sparse.map(() => 5))        // [пустой слот, 5]
console.log(sparse.filter(() => true))  // [1]
console.log(sparse.includes(undefined)) // true
console.log(sparse.findIndex(x => x === undefined)) // 0
```

Отсутствующее свойство и свойство со значением `undefined` различаются через `Object.hasOwn(sparse, 0)`. Для обычного каталога легче сразу создавать плотные массивы.

[[Array — порядок и мутации]] · [[Агрегация и группировка данных]] · [MDN · Array](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array)
