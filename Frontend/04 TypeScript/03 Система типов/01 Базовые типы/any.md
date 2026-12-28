# any — где теряется проверка типов

`any` позволяет читать произвольные свойства, вызывать методы и присваивать результат почти любому типу. Явный `any` разрешён даже в режиме `strict`. Флаг `noImplicitAny` обнаруживает случаи неявного появления этого типа, например у параметра без аннотации и контекста.

## Ложная гарантия

```ts
const data: any = { price: '2400' }
const price: number = data.price
const actual = typeof price // во время выполнения "string"

// @ts-expect-error Исключение из правила присваивания
const impossible: never = data
```

Компилятор разрешит `price.toFixed(2)`, хотя метод отсутствует у строки. Аннотация ничего не преобразует. Следующий вызов, получивший `price`, будет считать значение проверенным числом.

## Как локализовать риск

```ts
function parsePrice(text: string): number {
  const input: unknown = JSON.parse(text)
  if (typeof input === 'number' && Number.isFinite(input)) {
    return input
  }
  throw new TypeError('Ожидалась конечная числовая цена')
}

const price = parsePrice('2400') // number
```

Здесь стандартная сигнатура `JSON.parse` допускает `any`. Переменная `input` сразу ограничивает дальнейшие операции. Строковое значение внутри JSON останется строкой и не пройдёт проверку.

При миграции библиотеки без деклараций начни с одной обёртки, возвращающей [[unknown]]. Постепенно уточняй контракт по мере добавления проверок.

[[Иерархия типов|Таблица присваиваемости]] · [[Type Assertions]] · [[Безопасное использование assertions]]

[TypeScript Handbook о типе any](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#any)
