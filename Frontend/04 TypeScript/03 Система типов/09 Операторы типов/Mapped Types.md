# Mapped Types — преобразование полей модели

У товара есть название, цена и необязательная скидка. Для формы редактирования нужен отдельный признак изменения каждого поля. Если перечислить поля дважды, форма может отстать от модели.

```ts
type Product = { readonly title: string; price: number; sale?: number }
type DirtyFlags<T> = {
  -readonly [K in keyof T]-?: boolean
}

const dirty: DirtyFlags<Product> = {
  title: false,
  price: true,
  sale: false
}

dirty.title = true
// @ts-expect-error Признак изменения нужен даже для необязательной скидки
const incomplete: DirtyFlags<Product> = { title: true, price: false }
```

`K in keyof T` обходит ключи модели. Для каждого нового поля задаётся `boolean`. Модификаторы `-readonly` и `-?` снимают ограничения записи и необязательность. Если их опустить, классическое отображение по `keyof T` сохранит исходные модификаторы.

## Как оставить связь с типом значения

```ts
type Validators<T> = {
  [K in keyof T]: (value: T[K]) => boolean
}

type Product = { title: string; price: number }
const rules: Validators<Product> = {
  title: value => value.trim().length > 0,
  price: value => Number.isFinite(value) && value >= 0
}
```

Для заголовка компилятор подставляет `string`, для цены — `number`. Если ключи должны стать другими, см. [[Key Remapping as]].

Запись `{ [key: string]: boolean }` описывает словарь с произвольными строковыми ключами. Она не требует полного набора полей товара. Разницу разбирают [[Index Signatures]], [[Record]] и [[keyof]].

[TypeScript Handbook об отображаемых типах](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html) · [[Операторы типов]]
