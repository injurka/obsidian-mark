# Generics — как связать типы входа и результата

Представь таблицу товаров. В колонке «Цена» нужно отформатировать число, в колонке «Название» — строку. Код чтения одинаковый. Если функция при любом ключе возвращает `string | number`, вызывающей стороне приходится заново доказывать тип даже для известной колонки.

## 1. Два параметра типа

```ts
type Product = { title: string; price: number }
const product: Product = { title: 'Рюкзак', price: 2400 }

function getProperty<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key]
}

const price = getProperty<Product, 'price'>(product, 'price')
const label = price.toFixed(2) // string, "2400.00"

// @ts-expect-error У Product нет ключа discount
getProperty<Product, 'discount'>(product, 'discount')
```

`T` представляет тип всей строки таблицы. `K` представляет конкретный ключ. Ограничение `extends keyof T` проверяет, доступно ли поле, а `T[K]` вычисляет тип его значения. В первом вызове результат `Product['price']` равен `number`.

```mermaid
flowchart LR
    P["T = Product"] --> U["keyof T = title или price"]
    U --> K["K = price"]
    P --> V["Тип выбранного поля T[K]"]
    K --> V
    V --> N["number"]
```

В JavaScript после компиляции остаётся чтение `obj[key]`. Из внешних данных компилятор автоматически не получит проверенный товар. Сначала опиши границу через [[unknown]] и проверь фактическую структуру.

## Где ещё работает тот же приём

```ts
interface Page<T> {
  items: readonly T[]
  total: number
}

class Selection<T> {
  private entries = new Set<T>()
  add(item: T) { this.entries.add(item) }
  values(): T[] { return [...this.entries] }
}

const page: Page<number> = { items: [42], total: 1 }
const selected = new Selection<number>()
page.items.forEach(id => selected.add(id))
const ids = selected.values() // number[]
```

У функции параметры типа можно выбрать заново при каждом вызове. У `Selection<number>` они закреплены за экземпляром. Аналогичные приёмы разобраны в [[Generic Functions]], [[Generic Interfaces]] и [[Generic Classes]].

## Продолжить пример

[[Generic Inference|2. Убрать явные параметры]] → [[Generic Constraints|3. Выбрать ограничение]] → [[keyof в ограничениях|4. Прочитать динамическую колонку]].

Все листинги в этой серии рассчитаны на `strict: true`. Строка под `@ts-expect-error` намеренно нарушает контракт, чтобы `tsc --noEmit` сообщил, если ошибка исчезнет. Отрицательные примеры предназначены для проверки типов.

[TypeScript Handbook об обобщениях](https://www.typescriptlang.org/docs/handbook/2/generics.html) · [[Система типов]]
