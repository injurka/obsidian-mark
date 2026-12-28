# Promise.all

Метод **`Promise.all(iterable)`** возвращает промис, который выполнится тогда, когда будут выполнены все промисы, переданные в виде перечисляемого аргумента, или отклонено любое из переданных промисов.

Например, `Promise.all`, представленный ниже, выполнится спустя 3 секунды, его результатом будет массив `[1, 2, 3]`:

```javascript
Promise.all([
  new Promise(res => setTimeout(() => res(1), 3000)), // 1
  new Promise(res => setTimeout(() => res(2), 2000)), // 2
  new Promise(res => setTimeout(() => res(3), 1000))  // 3
]).then(alert); // когда все промисы выполнятся, результат будет 1,2,3
// каждый промис даёт элемент массива
```

Обратите внимание, что порядок элементов массива в точности соответствует порядку исходных промисов. Даже если первый промис будет выполняться дольше всех, его результат всё равно будет первым в массиве.

**Если любой из промисов завершится с ошибкой, то промис, возвращённый `Promise.all`, немедленно завершается с этой ошибкой.**

Например:
```javascript
Promise.all([
  new Promise((res, rej) => setTimeout(() => res(1), 1000)),
  new Promise((res, rej) => setTimeout(() => rej(new Error("Ошибка!")), 2000)),
  new Promise((res, rej) => setTimeout(() => res(3), 3000))
]).catch(alert); // Error: Ошибка!

```

Здесь второй промис завершится с ошибкой через 2 секунды. Это приведёт к немедленной ошибке в `Promise.all`, так что выполнится `.catch`: ошибка этого промиса становится ошибкой всего `Promise.all`.

## Граница поведения

При пустом входе ждать нечего. Первая ошибка отклоняет общий промис, но начатые запросы продолжают работу. Для их остановки нужен общий сигнал отмены.

## Учебная реализация

Для наглядности материализуем конечный iterable внутри исполнителя. Статический тип рассчитан на однородные значения и обычные промисы, без точного вывода кортежей и поддержки подклассов Promise.

```typescript
function promiseAll<T>(input: Iterable<T | PromiseLike<T>>): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const list = Array.from(input)
    const results: T[] = []
    let left = list.length
    if (!left) return resolve([])
    list.forEach((value, index) => {
      Promise.resolve(value).then(item => {
        results[index] = item
        if (--left === 0) resolve(results)
      }, reject)
    })
  })
}
```

[[Promise]] · [MDN · Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all)
