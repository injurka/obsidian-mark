# never — когда вариантов не осталось

У `never` нет возможных значений. Он появляется после исчерпывающего разбора объединения и в сигнатуре функции, которая никогда не возвращает управление обычным способом, например всегда выбрасывает исключение.

## Как заметить новый вариант

```ts
type Status = 'available' | 'sold'

function assertNever(value: never): never {
  throw new Error('Неизвестное состояние ' + value)
}

function label(status: Status): string {
  switch (status) {
    case 'available': return 'В наличии'
    case 'sold': return 'Продано'
    default: return assertNever(status)
  }
}
```

После двух `case` в ветке `default` не остаётся допустимого значения. Если добавить `'reserved'` в `Status`, компилятор укажет на передачу этого варианта в `assertNever`. Само исключение полезно, если во время выполнения пришли данные, нарушающие контракт.

## Почему never исчезает из объединения

```ts
type WithoutNumbers<T> = T extends number ? never : T
type Label = WithoutNumbers<string | number> // string

declare const loose: any
// @ts-expect-error Даже any нельзя присвоить never
const impossible: never = loose
```

При распределении условного типа числовой вариант даёт `never`. Объединение `string | never` сводится к `string`, потому что пустое множество ничего не добавляет.

Функция с результатом [[void (TS)|void]] может успешно завершиться. Функция с результатом `never` до обычного возврата не доходит.

[[Иерархия типов|Таблица присваиваемости]] · [[Exhaustiveness Checking]] · [[Union Distribution]] · [[Exclude]]

[TypeScript Handbook о never](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#the-never-type)
