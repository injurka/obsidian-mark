# Generic Constraints — что гарантирует extends

После [[Generic Inference|вывода параметров]] компилятору нужно проверить, допустимы ли выбранные типы. Ограничение даёт телу функции минимальные гарантии и одновременно ограничивает возможные вызовы.

## 3. Ограничение одного параметра через другой

```ts
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key]
}

const product = { title: 'Рюкзак', price: 2400 }
const amount = getProperty(product, 'price') // number
const invoice = { total: 2400 }
const sum = getProperty(invoice, 'total') // number

// @ts-expect-error У товара нет поля total
getProperty(product, 'total')
```

У товара `keyof T` равен `'title' | 'price'`, у счёта — `'total'`. В каждом вызове набор разрешённых ключей зависит от первого аргумента. Одного `K extends string` недостаточно. Тип строки допускает и имена отсутствующих полей, а некоторые корректные ключи бывают числами и символами.

## Ограничение формы объекта

Если функция всегда пользуется одним полем, можно потребовать его напрямую. Сохранять `T` полезно, когда вызывающая сторона рассчитывает получить исходный объект со всеми дополнительными свойствами.

```ts
function logLength<T extends { length: number }>(value: T): T {
  console.log(value.length)
  return value
}

const item = logLength({ length: 10, unit: 'см' })
const unit = item.unit // string
logLength('Рюкзак')
// @ts-expect-error У числа нет length
logLength(42)
```

Функция обещает вернуть именно `T`. Созданный внутри объект `{ length: 0 }` сам по себе такого обещания не выполняет, ведь у переданного типа может быть обязательное поле `unit`. Если нужен только числовой результат, достаточно параметра `value: { length: number }` без обобщения.

Начало — [[Generics]]. Дальше — [[keyof в ограничениях|4. Зависимость результата от ключа]] и [[Indexed Access Types]].

[TypeScript Handbook о зависимых ограничениях](https://www.typescriptlang.org/docs/handbook/2/generics.html#using-type-parameters-in-generic-constraints)
