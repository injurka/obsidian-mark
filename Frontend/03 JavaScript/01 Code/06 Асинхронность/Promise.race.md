# Promise.race

`Promise.race` передаёт первый результат или первую ошибку без ожидания остальных операций.

Например, тут результат будет `1`:

```javascript
Promise.race([
  new Promise((res, rej) => setTimeout(() => res(1), 1000)),
  new Promise((res, rej) => setTimeout(() => rej(new Error("Ошибка!")), 2000)),
  new Promise((res, rej) => setTimeout(() => res(3), 3000))
]).then(alert); // 1
```

Быстрее всех выполнился первый промис, он и дал результат. После этого остальные промисы игнорируются.

## Граница поведения

Первый исход определяет результат, включая ошибку. У пустого входа первого события никогда не появится, поэтому промис остаётся в состоянии pending. Таймер в гонке сам по себе не останавливает запрос.

## Учебная реализация

Для наглядности материализуем конечный iterable внутри исполнителя. Статический тип рассчитан на однородные значения и обычные промисы, без точного вывода кортежей и поддержки подклассов Promise.

```typescript
function promiseRace<T>(input: Iterable<T | PromiseLike<T>>): Promise<T> {
  return new Promise((resolve, reject) => {
    const list = Array.from(input)

    list.forEach((value, index) => {
      Promise.resolve(value).then(resolve, reject)
    })
  })
}
```

[[Promise]] · [MDN · Promise.race](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/race)
