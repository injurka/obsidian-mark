# Fetch API

Запрос каталога может завершиться тремя разными способами. Обрыв соединения отклоняет промис. Серверный ответ 404 приходит как `Response`, и приложение решает, как трактовать статус. Наконец, у успешного ответа может отсутствовать тело или встретиться повреждённый JSON.

```js
async function readJson(url, signal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  if (response.status === 204) return null
  const body = await response.text()
  return body.trim() ? JSON.parse(body) : null
}

const controller = new AbortController()
readJson('/api/catalog', controller.signal).then(console.log).catch(error => {
  if (error.name !== 'AbortError') console.error(error)
})
// При уходе со страницы вызовите controller.abort()
```

Здесь пустое тело по контракту допускается. Если сервер обязан вернуть массив товаров, пустой ответ стоит показать как ошибку протокола. При быстром поиске создавайте новый контроллер на запрос и не позволяйте старому ответу затереть свежий.

[MDN · Using Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch) · [[Promise.allSettled]]

## Установка параметров запроса

Метод `fetch()` может принимать второй параметр - объект `init`, который позволяет вам контролировать различные настройки:

```js
// Пример отправки POST запроса:
async function postData(url = "", data = {}) {
  // Default options are marked with *
  const response = await fetch(url, {
    method: "POST", // *GET, POST, PUT, DELETE, etc.
    mode: "cors", // no-cors, *cors, same-origin
    cache: "no-cache", // *default, no-cache, reload, force-cache, only-if-cached
    credentials: "same-origin", // include, *same-origin, omit
    headers: {
      "Content-Type": "application/json",
      // 'Content-Type': 'application/x-www-form-urlencoded',
    },
    redirect: "follow", // manual, *follow, error
    referrerPolicy: "no-referrer", // no-referrer, *client
    body: JSON.stringify(data), // body data type must match "Content-Type" header
  });
  if (!response.ok) throw new Error('HTTP ' + response.status)
  if (response.status === 204) return null
  const body = await response.text()
  return body.trim() ? JSON.parse(body) : null
}

postData("https://example.com/answer", { answer: 42 }).then((data) => {
  console.log(data); // JSON data parsed by `response.json()` call
});
```

## Отправка запроса с учётными данными

Чтобы браузеры могли отправлять запрос с учётными данными (даже для cross-origin запросов), добавьте `credentials: 'include'` в объект `init`, передаваемый вами в метод `fetch()`:

```js
fetch("https://example.com", {
  credentials: "include",
});
```

Если вы хотите отправлять запрос с учётными данными только если URL принадлежит одному источнику (origin) что и вызывающий его скрипт, добавьте credentials: 'same-origin'.

```js
// Вызывающий скрипт принадлежит источнику 'https://example.com'
fetch("https://example.com", {
  credentials: "same-origin",
});
```

Напротив, чтобы быть уверенным, что учётные данные не передаются с запросом, используйте credentials: 'omit':

```js
fetch("https://example.com", {
  credentials: "omit",
});
```

## Источники
- #### [mdn](https://developer.mozilla.org/ru/docs/Web/API/Fetch_API/Using_Fetch)
- #### [learn.js](https://learn.javascript.ru/fetch)

## Когда успешного статуса мало

В [[Карточка товара — проверка данных и смена маршрута]] показано, как отличить пустое тело от неправильного объекта и защитить экран от запоздалого ответа. Для пакетных загрузок см. [[Очередь запросов и отмена]].
