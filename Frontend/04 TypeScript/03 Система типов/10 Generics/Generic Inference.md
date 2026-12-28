# Generic Inference — вывод параметров типа

В [[Generics|первой версии getProperty]] мы явно записали тип товара и имя поля. Оба уже известны из значений. Посмотрим, какую информацию компилятор сохранит без подсказок.

## 2. Сравнить литерал и строку

```ts
function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key]
}

const product = { title: 'Рюкзак', price: 2400 }
const column = 'price'
const price = getProperty(product, column) // number
const title = getProperty(product, 'title') // string

let editable = 'price'
// @ts-expect-error editable имеет тип string, в нём может быть любое имя
getProperty(product, editable)
```

У `const column` сохранился тип `'price'`. Изменяемая переменная `editable` расширилась до `string`. Поле `price` самого объекта тоже допускает последующее изменение, поэтому его тип `number`, хотя весь объект объявлен через `const`. Сравни [[Widening и Narrowing]] и [[as const]].

## Два аргумента не всегда дают объединение

```ts
function choose<T>(a: T, b: T): T {
  return Math.random() > 0.5 ? a : b
}

const id = choose(1, 2) // 1 | 2
// @ts-expect-error Компилятор не выводит здесь смешанное объединение
choose(1, 'draft')
const key = choose<number | string>(1, 'draft') // string | number
```

Когда набор вариантов задаёт первый аргумент, второй можно исключить из кандидатов на вывод через `NoInfer`, встроенный начиная с TypeScript 5.4.

```ts
function initialColumn<K extends string>(
  columns: readonly K[], initial: NoInfer<K>
): K {
  return initial
}

const columns = ['price', 'title'] as const
const current = initialColumn(columns, 'price') // 'price' | 'title'
// @ts-expect-error Значение discount не расширяет набор колонок
initialColumn(columns, 'discount')
```

`NoInfer` управляет выводом на месте вызова. Модификаторы `in` и `out` описывают [[Variance Annotations|вариантность]] и решают другую задачу.

Дальше — [[Generic Constraints|3. Понять, что гарантирует extends]] и [[keyof в ограничениях|4. Прочитать динамическую колонку]].

[TypeScript 5.4 о NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html#the-noinfer-utility-type) · [[Вывод типов]]
