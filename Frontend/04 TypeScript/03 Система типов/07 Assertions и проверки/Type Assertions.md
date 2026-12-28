# Утверждение типа и проверка значения

Утверждение `value as T` сообщает компилятору, какой тип использовать для дальнейшего анализа. После сборки выражение остаётся тем же значением. Утверждение не проверяет наличие элемента в DOM, не разбирает JSON и не превращает строку в число.

## Когда DOM требует проверки

```ts
const node = document.querySelector('#price')
// node имеет тип Element | null

if (node instanceof HTMLInputElement) {
  const price = node.valueAsNumber
  if (Number.isFinite(price)) console.log(price.toFixed(2))
}
```

Если на странице есть `<input id="price" type="number">`, браузер предоставляет числовое значение через `valueAsNumber`. При пустом или некорректном вводе оно может оказаться `NaN`. Проверка `instanceof` подтверждает тип узла, проверка `Number.isFinite` — пригодность данных.

```ts
function readUnchecked() {
  const input = document.querySelector('#price') as HTMLInputElement
  return input.value
}
```

Во втором случае компилятор доверился разработчику. Если шаблон поменяется и поле исчезнет, чтение `value` приведёт к исключению. Это реальная цена допущения. Утверждение оправданно только при известном внешнем инварианте, который можно объяснить и проверить.

## Две формы записи

```ts
function lengths(value: unknown) {
  const first = value as string
  const second = <string>value
  return [first.length, second.length]
}
```

Обе формы требуют, чтобы вызывающая сторона гарантировала строку. Синтаксис угловых скобок конфликтует с JSX в файлах `.tsx`. Подробнее — [[as синтаксис]] и [[Угловые скобки Type Assertion]].

## Почему двойное утверждение опасно

```ts
const width = '120px'
// @ts-expect-error Строка и число не имеют необходимого пересечения
const invalid = width as number
const unchecked = width as unknown as number
const actual = typeof unchecked // "string" во время выполнения
```

Промежуточный `unknown` позволяет обойти проверку совместимости, но значение остаётся текстом. Если требуется размер элемента на экране, используй `getBoundingClientRect().width`. Для пользовательской строки сначала определи разрешённый формат и единицы измерения. Например, `parseFloat('120%')` даст число 120, хотя оно не обозначает ширину в пикселях.

## Сохранение литералов через as const

```ts
type Status = 200 | 404
const reply = { status: 200, tags: ['catalog', 'public'] } as const
const status: Status = reply.status // литерал 200

// @ts-expect-error Свойство доступно только для чтения
reply.status = 404
```

[[as const]] сохраняет литеральные типы и делает свойства литералов доступными только для чтения. Уже существующий объект, переданный по ссылке, остаётся изменяемым через собственный контракт. Для отдельной проверки соответствия модели пригодится [[satisfies]].

## Перенести проверку в утверждающую функцию

```ts
function assertString(value: unknown): asserts value is string {
  if (typeof value !== 'string') {
    throw new TypeError('Ожидалась строка')
  }
}

function normalizeTitle(value: unknown): string {
  assertString(value)
  return value.trim().toUpperCase()
}
```

Сигнатура `asserts value is string` сообщает о сужении после успешного возврата. Реальную проверку выполняет тело функции. Если ошибочно удалить условие и оставить сигнатуру, TypeScript продолжит ей доверять. Для такой функции нужны случаи с числом, пустой строкой и `null`.

[[Assertion Functions]] · [[Type Guards]] · [[Безопасное использование assertions]] · [[unknown]] · [[Иерархия типов]]

[TypeScript Handbook об утверждениях типов](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions)
