# Promise.allSettled

Метод **`Promise.allSettled()`** возвращает промис, который исполняется когда все полученные промисы завершены (исполнены или отклонены), содержащий массив результатов исполнения полученных промисов.

Всегда ждёт завершения всех промисов. В массиве результатов будет

- `{status:"fulfilled", value:результат}` для успешных завершений,
- `{status:"rejected", reason:ошибка}` для ошибок.

---

## Примеры использования

```javascript
let urls = [
  'https://api.github.com/users/iliakan',
  'https://api.github.com/users/remy',
  'https://no-such-url'
];

Promise.allSettled(urls.map(url => fetch(url)))
  .then(results => { // (*)
    results.forEach((result, num) => {
      if (result.status == "fulfilled") {
        alert(`${urls[num]}: ${result.value.status}`);
      }
      if (result.status == "rejected") {
        alert(`${urls[num]}: ${result.reason}`);
      }
    });
  });
```

HTTP 404 сам по себе даёт исполненный `fetch` с `response.ok === false`. Если нужен статус rejected для HTTP-ошибок, выбрасывайте ошибку до передачи результата в комбинатор. См. [[Fetch API]].

## Граница поведения

Пустой набор даёт `[]`. Для двух независимых виджетов можно отобразить успешный результат рядом с ошибкой второго. Поле `status` позволяет TypeScript выбрать между `value` и `reason`.

## Учебная реализация

Для наглядности материализуем конечный iterable внутри исполнителя. Статический тип рассчитан на однородные значения и обычные промисы, без точного вывода кортежей и поддержки подклассов Promise.

```typescript
function promiseAllSettled<T>(input: Iterable<T | PromiseLike<T>>): Promise<PromiseSettledResult<T>[]> {
  return new Promise((resolve) => {
    const list = Array.from(input)
    const results: PromiseSettledResult<T>[] = []
    let left = list.length
    if (!left) return resolve([])
    function finish(index: number, entry: PromiseSettledResult<T>) {
      results[index] = entry
      if (--left === 0) resolve(results)
    }
    list.forEach((value, index) => {
      Promise.resolve(value).then(
        item => finish(index, { status: 'fulfilled', value: item }),
        reason => finish(index, { status: 'rejected', reason })
      )
    })
  })
}
```

[[Promise]] · [MDN · Promise.allSettled](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled)
