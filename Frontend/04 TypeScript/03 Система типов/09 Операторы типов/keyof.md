# keyof — какие ключи разрешены типом

Оператор `keyof` получает тип допустимых ключей. Для обычной модели с явно описанными полями это объединение литералов. Среди ключей встречаются строки, числа и символы.

```ts
const internal = Symbol('internal')
type Product = {
  title: string
  price: number
  0: string
  [internal]: boolean
}

type Key = keyof Product // 'title' | 'price' | 0 | typeof internal
const id: Key = internal
// @ts-expect-error Поля stock нет
const missing: Key = 'stock'
```

## Чем отличаются модели

| Выражение | Результат |
| --- | --- |
| `keyof { [i: number]: string }` | `number` |
| `keyof { [s: string]: number }` | `string` и `number` из-за преобразования числовых ключей в строки |
| `keyof unknown` | `never`, до проверки нет гарантированных ключей |
| `keyof any` | `string`, `number` и `symbol` |
| `keyof (A \| B)` | Ключи, доступные в обоих вариантах |

У экземпляра класса видны публичные члены экземпляра. Статические свойства относятся к типу конструктора.

```ts
class Product {
  static currency = 'RUB'
  private revision = 1
  constructor(public title: string) {}
  label() { return this.title }
}

type InstanceKey = keyof Product // 'title' | 'label'
type ClassKey = keyof typeof Product // 'prototype' | 'currency'
```

## Почему Object.keys даёт другой результат

`Object.keys` во время выполнения перечисляет собственные перечисляемые строковые ключи. Метод прототипа `label` и ключ-символ в такой список не попадут. При этом у фактического объекта могут быть дополнительные поля, потерянные при присваивании более узкому контракту. Приведение результата к `Array<keyof T>` требует отдельного обоснования.

[[keyof в ограничениях|Использование в getProperty]] · [[Index Signatures]] · [[Indexed Access Types]] · [[typeof в позиции типа]]

[TypeScript Handbook об операторе keyof](https://www.typescriptlang.org/docs/handbook/2/keyof-types.html)
