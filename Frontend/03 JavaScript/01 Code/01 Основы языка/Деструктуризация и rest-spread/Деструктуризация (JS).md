# Деструктуризация в JavaScript

Деструктуризация (Destructuring assignment) — это синтаксис, позволяющий извлекать значения из массивов или свойства из объектов в отдельные переменные.

## Деструктуризация объектов
```js
const user = { name: 'Alice', age: 25 };
const { name, age } = user;
```

## Деструктуризация массивов
```js
const rgb = [255, 128, 0];
const [red, green, blue] = rgb;
```

## Связанные темы
- [[rest|Оператор rest]]
- [[spread|Оператор spread]]

## Отсутствующее свойство и явный null

```js
const response = { items: [{ id: 7 }], cursor: null }
const { items: [first, ...others] = [], cursor = 'start', limit = 20 } = response
console.log(first.id, others.length, cursor, limit) // 7 0 null 20
first.id = 8
console.log(response.items[0].id) // 8
```

Значение по умолчанию применяется к `undefined`. Явный `null` у курсора сохраняется и может означать конец выдачи. Пустой массив оставит `first` неопределённым. Если сам `items` может быть `null`, сначала нормализуйте его выражением `response.items ?? []`. Новая переменная `first` указывает на тот же объект. Запись в его поле видна в исходном ответе.

[[Операторы присваивания]] · [[Методы объектов]]
