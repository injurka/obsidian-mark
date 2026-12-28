# void — результат не используется

Если функция только пишет сообщение в журнал, в контракте можно явно указать `void`. В таком теле компилятор не позволит вернуть число или строку.

```ts
function log(message: string): void {
  console.log(message)
}

function broken(): void {
  // @ts-expect-error Объявленный результат void не допускает return 42
  return 42
}
```

## Почему колбэк может вернуть число

```ts
const ids: number[] = []
const record: (id: number) => void = id => ids.push(id)
const result = record(42) // статический тип void

// @ts-expect-error Контракт не обещает число
const length: number = result
```

`push` возвращает новую длину. Контракт колбэка разрешает проигнорировать её. Поэтому вызов `record(42)` в JavaScript вернёт `1`, но вызывающий код TypeScript не может рассчитывать на числовой результат. Так же устроен колбэк `forEach`.

Если важно дождаться записи, используй явный контракт `() => Promise<void>` и обработай возможную ошибку. Тип `() => void` сам по себе такого ожидания не обещает.

Сравни с [[never]], [[null и undefined]] и [[Иерархия типов|таблицей присваивания значений]].

[TypeScript Handbook о возврате void](https://www.typescriptlang.org/docs/handbook/2/functions.html#return-type-void)
