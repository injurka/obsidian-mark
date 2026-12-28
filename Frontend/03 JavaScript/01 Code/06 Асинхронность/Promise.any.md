# Promise.any

Метод очень похож на `Promise.race`, но ждёт только первый _успешно выполненный_ промис, из которого берёт результат.

Если ни один из переданных промисов не завершится успешно, тогда возвращённый объект Promise будет отклонён с помощью `AggregateError` – специального объекта ошибок, который хранит все ошибки промисов в своём свойстве `errors`.

Синтаксис:

```javascript
const promise = Promise.any([Promise.reject("сбой"), 1]); // успех с 1
```

Например, здесь, результатом будет `1`:

```javascript
Promise.any([
  new Promise((res, rej) => setTimeout(() => rej(new Error("Ошибка!")), 1000)),
  new Promise((res, rej) => setTimeout(() => res(1), 2000)),
  new Promise((res, rej) => setTimeout(() => res(3), 3000))
]).then(alert); // 1
```

## Граница поведения

Успех одного источника достаточен. При пустом входе нет ни одного шанса на успех. Результат сразу отклонён с `AggregateError` и пустым `errors`. При полном отказе причины в `errors` идут в порядке входных элементов.

## Учебная реализация

Для наглядности материализуем конечный iterable внутри исполнителя. Статический тип рассчитан на однородные значения и обычные промисы, без точного вывода кортежей и поддержки подклассов Promise.

```typescript
function promiseAny<T>(input: Iterable<T | PromiseLike<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    const list = Array.from(input)
    const errors: unknown[] = []
    let left = list.length
    if (!left) return reject(new AggregateError(errors))
    list.forEach((value, index) => {
      Promise.resolve(value).then(resolve, reason => {
        errors[index] = reason
        if (--left === 0) reject(new AggregateError(errors))
      })
    })
  })
}
```

[[Promise]] · [MDN · Promise.any](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/any)
