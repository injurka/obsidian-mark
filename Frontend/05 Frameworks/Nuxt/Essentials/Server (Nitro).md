# Что происходит в Nitro до рендера товара

У страницы `/products/42` и ресурса `/api/products/42` разные ответы. За HTML отвечает страница Nuxt, за JSON — обработчик Nitro. В стандартной структуре Nuxt 4 папка `server/` остаётся в корне проекта рядом с `app/`.

## Один обработчик для двух способов входа

Файл `server/api/products/[id].get.ts` подходит для GET-запросов к динамическому адресу. Массив имитирует публичную выборку из базы.

```ts
const products = [
  { id: '42', name: 'Городской рюкзак', priceRub: 4900 },
  { id: '43', name: 'Дорожная сумка', priceRub: 6200 }
]

export default defineEventHandler(event => {
  const id = getRouterParam(event, 'id')
  if (!id || !/^[1-9]\d*$/.test(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid product ID' })
  }
  const product = products.find(item => item.id === id)
  if (!product) {
    throw createError({ statusCode: 404, statusMessage: 'Product not found' })
  }
  return product
})
```

Во время SSR относительный запрос из `useFetch` может попасть прямо к серверному обработчику внутри процесса. В браузерной вкладке Network отдельной строки API тогда нет. После перехода через `NuxtLink` запрос приходит уже по HTTP. У клиента, открывшего URL API напрямую, есть тот же доступ к обработчику, поэтому проверка параметра на странице не заменяет проверку здесь.

| Запрос | Статус | Кто принял решение |
| --- | ---: | --- |
| `GET /api/products/42` | 200 | Найден рюкзак |
| `GET /api/products/abc` | 400 | Неверный формат идентификатора |
| `GET /api/products/99` | 404 | В выборке нет такого товара |

Фильтры вида `?currency=RUB` читают через `getQuery(event)`. Для записи через POST тело доступно через `await readBody(event)`. В обоих случаях перед использованием проверь форму и допустимые значения во время выполнения. Тип TypeScript не проверит HTTP-запрос.

## Что вынести из обработчика

- Общий контекст запроса можно заполнить в `server/middleware/`. Эти файлы выполняются для серверных запросов до основного обработчика. Проверку входа при навигации смотри в [[Middleware и авторизация (Nuxt)]].
- При обращении к закрытому каталогу прочти конфигурацию через `useRuntimeConfig(event)` и собери ответ из разрешённых полей. То, что вернул API, доступно пользователю. Поля `runtimeConfig.public` тоже доступны клиенту.
- Для данных с ограниченным сроком жизни у Nitro есть `useStorage()`. Долговечность и совместное использование между экземплярами зависят от драйвера. Не изменяй модульный массив в примере для хранения персональных корзин.

Если после публикации адрес возвращает HTML вместо JSON, проверь маршрут прокси и наличие запущенного сервера в [[Deployment]].

[[Routing]] · [[Data Fetching]] · [[Кэширование (Nuxt)]] · [Серверные маршруты Nuxt](https://nuxt.com/docs/4.x/directory-structure/server) · [Runtime config](https://nuxt.com/docs/4.x/guide/going-further/runtime-config)
