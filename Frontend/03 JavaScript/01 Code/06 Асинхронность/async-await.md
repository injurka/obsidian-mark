Добавленное перед определением функции ключевое слово `async` делает функцию асинхронной. Возвращаемое значение такой функции автоматически оборачивается в **Promise**:

```ts
async function getStarWarsMovies() {
  return 1
}

console.log(getStarWarsMovies()) // Promise { <state>: "fulfilled", <value>: 1 }
```

Ключевое слово `await` используется, чтобы дождаться выполнения асинхронной операции

☝️ Ключевое слово `await` может использоваться не только внутри асинхронных функций, но и в [модулях](https://doka.guide/js/modules/).

💡 Возможность использовать `await` вне асинхронной функции в модулях появилась в стандарте ES2022.

Попытка использовать `await` вне модуля и не в асинхронной функции приведёт к синтаксической ошибке:
`SyntaxError: await is only valid in async functions and the top level bodies of modules`

## Зависимые и независимые запросы

```js
const [product, rates] = await Promise.all([loadProduct(id), loadRates()])
const stock = await loadStock(product.sku)
```

Загрузка курсов не требует товара, поэтому оба запроса можно запустить вместе. Проверке остатков нужен SKU. Если курс недоступен, общий промис отклонится. Для необязательного блока выберите [[Promise.allSettled]]. Обработчик ошибок относится к тому `await`, который расположен внутри `try`. Выход из функции через `return loadProduct(id)` передаёт будущую ошибку вызывающему коду, а `return await loadProduct(id)` внутри `try` позволяет перехватить её в локальном `catch`.

[[Очередь запросов и отмена]] · [[Event Loop]]
