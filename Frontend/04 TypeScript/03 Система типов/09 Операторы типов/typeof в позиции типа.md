# typeof в позиции типа

В JavaScript выражение `typeof value` во время выполнения возвращает строку. В TypeScript та же запись справа от `type` позволяет сослаться на уже известный компилятору тип значения.

```ts
const point = { x: 0, y: 0 }
type Point = typeof point // { x: number; y: number }

function samePosition(a: Point, b: Point) {
  return a.x === b.x && a.y === b.y
}

const current = { x: 12, y: 0 }
const matches = samePosition(point, current) // false
// @ts-expect-error Координата y отсутствует
samePosition(point, { x: 12 })
```

## Описать ключ и значение

```ts
const labels = { price: 'Цена', title: 'Название' } as const
type Column = keyof typeof labels // 'price' | 'title'
type Label = (typeof labels)[Column] // 'Цена' | 'Название'
```

Здесь [[as const]] сохраняет литералы. Без него поля объекта обычно расширились бы до `string`. Порядок чтения выражения простой. Получаем тип объекта через `typeof`, вычисляем имена через `keyof` и читаем значения индексным доступом.

## Получить тип результата функции

```ts
function measure(selector: string) {
  const element = document.querySelector(selector)
  if (!element) return null
  const { x, y } = element.getBoundingClientRect()
  return { x, y }
}

type Measurement = ReturnType<typeof measure>
// { x: number; y: number } | null
```

Оператор в позиции типа не вызывает функцию. Для получения типа результата подходит `ReturnType<typeof measure>`. Сама функция перед чтением координат проверяет, нашёлся ли элемент.

[[typeof guard]] · [[keyof]] · [[Indexed Access Types]] · [[Операторы типов]]
