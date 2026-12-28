# Indexed Access Types — тип значения по ключу

Выражение `product.price` читает цену во время выполнения. В позиции типа `Product['price']` извлекает тип этого поля. Если контракт API изменится, зависящие от него типы будут вычислены заново при компиляции.

```ts
type Product = { title: string; price: number; sale?: number }

type Price = Product['price']               // number
type Cell = Product['price' | 'title']      // string | number
type AnyCell = Product[keyof Product]       // string | number | undefined
// @ts-expect-error Поле отсутствует в контракте
type Stock = Product['stock']
```

Механизм работает и с массивами. `number` вместо конкретного индекса означает тип произвольного элемента. У кортежа отдельные позиции можно читать точно.

```ts
const products = [
  { title: 'Рюкзак', price: 2400 },
  { title: 'Чехол', price: 450 }
]
type Product = (typeof products)[number]
type Label = Product['title'] // string

type Row = readonly [id: number, title: string]
type Id = Row[0]       // number
type Cell = Row[number] // number | string
```

## Связать значение и тип

Если имя поля хранится в переменной `const key = 'title'`, для получения типа нужен `Product[typeof key]`. У обобщённой функции роль такого ключа играет параметр типа `K`.

Статический тип элемента массива не гарантирует, что индекс существует в момент чтения. При `noUncheckedIndexedAccess` выражение `products[99]` получает также `undefined`. Сам тип `(typeof products)[number]` от этого не меняется.

[[keyof в ограничениях|Пример getProperty]] · [[typeof в позиции типа]] · [[Lookup Types]] · [[Массивы (Система типов)]]

[TypeScript Handbook об Indexed Access Types](https://www.typescriptlang.org/docs/handbook/2/indexed-access-types.html)
