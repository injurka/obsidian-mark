# Conditional Types — выбор типа по условию

Условный тип `T extends U ? Yes : No` проверяет присваиваемость и выбирает ветку. Это полезно, когда форма результата зависит от типа аргумента. Например, колонка каталога для чисел показывает денежный формат, для текста — обычную подпись, для остальных значений редактор пока не доступен.

```ts
type Editor<T> =
  T extends number ? 'money' :
  T extends string ? 'text' :
  'unsupported'

type Price = Editor<number> // 'money'
type Title = Editor<string> // 'text'
type Flag = Editor<boolean> // 'unsupported'
type Mixed = Editor<number | string> // 'money' | 'text'
```

## Проверять каждый вариант или всё объединение

Когда слева от `extends` стоит сам параметр типа, условие применяется отдельно к членам объединения. Если положить оба операнда в кортежи, проверка будет единой.

```ts
type Numeric<T> = T extends number ? T : never
type AllNumeric<T> = [T] extends [number] ? true : false

type Values = Numeric<1 | 2 | 'unknown'> // 1 | 2
type Complete = AllNumeric<1 | 2 | 'unknown'> // false
type Empty = Numeric<never> // never
```

В первом случае неподходящая ветка возвращает `never` и исчезает из результата. Во втором одна строка делает всё объединение несовместимым с `number`.

## Извлечь часть совпавшего типа

```ts
type ItemOf<T> = T extends readonly (infer Item)[] ? Item : T
type A = ItemOf<readonly number[]> // number
type B = ItemOf<string> // string
```

Проверка типов исчезает после компиляции. Если интерфейс действительно выбирает редактор по данным, потребуется соответствующая логика в JavaScript.

[[Union Distribution]] · [[infer]] · [[Exclude]] · [[Обобщения и infer]] · [[Операторы типов]]

[TypeScript Handbook об условных типах](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html)
