# unknown — проверить данные перед использованием

Переменная типа `unknown` принимает любое значение, включая `null`. Обращение к полям требует предварительного сужения. Это полезно на границе с JSON, хранилищем браузера или сторонней библиотекой.

## Прочитать товар из ответа

```ts
type Product = { title: string; price: number }

function isProduct(input: unknown): input is Product {
  return typeof input === 'object'
    && input !== null
    && 'title' in input
    && typeof input.title === 'string'
    && 'price' in input
    && typeof input.price === 'number'
    && Number.isFinite(input.price)
}

function display(input: unknown): string {
  if (!isProduct(input)) return 'Некорректный товар'
  return input.title + ' — ' + input.price.toFixed(2)
}

const ok = display({ title: 'Рюкзак', price: 2400 })
const bad = display({ title: 'Рюкзак', price: '2400' })
```

`ok` содержит строку «Рюкзак — 2400.00», `bad` — сообщение об ошибке. Проверка `input !== null` обязательна, так как `typeof null` возвращает `'object'`. Наличие поля и тип его значения проверяются раздельно.

## Что компилятор не проверяет за нас

```ts
function read(input: unknown) {
  // @ts-expect-error До сужения свойства неизвестны
  const title = input.title
  return title
}
```

Запись `input as Product` подавила бы ошибку без проверки данных. В пользовательском предикате компилятор также доверяет объявленному результату. Для `isProduct` нужны отдельные проверки на `null`, отсутствующую цену и некорректные типы полей.

[[Иерархия типов|Таблица присваиваемости]] · [[any]] · [[Narrowing]] · [[User Defined Type Predicates]] · [[in operator]]

[TypeScript Handbook о сужении типов](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
