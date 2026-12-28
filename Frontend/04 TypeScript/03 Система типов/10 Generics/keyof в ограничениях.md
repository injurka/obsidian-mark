# keyof в ограничениях

В [[Generic Constraints|предыдущем примере]] ключ проверялся для конкретного товара. В таблице нужная колонка может стать известна только в момент выполнения. Что тогда вернёт `getProperty`?

## 4. Прочитать колонку по выбранному ключу

```ts
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key]
}

type Product = { title: string; price: number; sale?: number }
const product: Product = { title: 'Рюкзак', price: 2400 }
const key = Math.random() > 0.5 ? 'price' : 'title'

const value = getProperty(product, key) // string | number
const sale = getProperty(product, 'sale') // number | undefined
const amount = getProperty(product, 'price') // number

// @ts-expect-error У Product нет поля stock
getProperty(product, 'stock')
// @ts-expect-error У строки нет метода toFixed
value.toFixed(2)
```

При `strictNullChecks` необязательная скидка может отсутствовать. Для цены можно сразу вызвать `amount.toFixed(2)`. Для переменной колонки понадобится проверка самого результата, например `typeof value === 'number'`.

## Почему нужен отдельный K

```ts
function readWide<T>(obj: T, key: keyof T): T[keyof T] {
  return obj[key]
}

const product = { title: 'Рюкзак', price: 2400 }
const wide = readWide(product, 'price') // string | number
```

`keyof T` уже проверяет допустимость ключа. Но при `T[keyof T]` компилятор объединяет значения всех полей. Дополнительный `K` позволяет вернуть именно значение переданного поля.

## Если колонка пришла из URL

```ts
const allowed = ['title', 'price'] as const
type Column = typeof allowed[number]

function parseColumn(raw: string | null): Column {
  return allowed.find(key => key === raw) ?? 'title'
}

const column = parseColumn('stock') // тип Column, значение 'title'
```

Явный перечень колонок ограничивает набор доступных полей даже при добавлении новых свойств в товар. Утверждение `raw as keyof Product` не проверяет фактическое значение строки.

[[Generics|Начало примера]] · [[Generic Inference|Вывод типов]] · [[keyof]] · [[Indexed Access Types]] · [[Pick]] · [[Omit]]

[TypeScript Handbook о доступе по ключу](https://www.typescriptlang.org/docs/handbook/2/indexed-access-types.html)
