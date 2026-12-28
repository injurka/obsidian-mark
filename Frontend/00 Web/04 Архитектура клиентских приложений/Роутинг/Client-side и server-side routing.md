# Клиентский и серверный роутинг

При прямом открытии `/products/42` сервер получает HTTP-запрос и выбирает документ, редирект или ошибку. Внутри [[SPA]] тот же адрес может обработать клиентский роутер, сохранив текущий документ. Для [[MPA]] обычный переход снова проходит через серверную маршрутизацию, если ответ не восстановлен из кэша.

## Как работает история

```js
function renderFromURL() {
  const color = new URL(location.href).searchParams.get('color')
  document.querySelector('#selection').textContent = color ?? 'Все цвета'
}

function selectColor(color) {
  const url = new URL(location.href)
  url.searchParams.set('color', color)
  history.pushState(null, '', url)
  renderFromURL()
}

window.addEventListener('popstate', renderFromURL)
renderFromURL()
```

На странице с элементом `#selection` вызов `selectColor('blue')` создаст запись истории и обновит подпись. Сам `pushState` не вызывает `popstate` и не запрашивает новый HTML. Назад и вперёд восстанавливают состояние через обработчик. Для исправления текущего адреса без отдельного шага истории служит `replaceState`.

## Проверка маршрута

Открой адрес из приложения, обнови вкладку и вставь ссылку в новое окно. Во всех случаях ожидается один товар с корректным заголовком. Отдельно проверь неизвестный товар, отсутствие прав и пропавший файл скрипта. Универсальный ответ с HTML и кодом `200` скрывает эти разные ситуации.

[History API на MDN](https://developer.mozilla.org/en-US/docs/Web/API/History_API/Working_with_the_History_API) · [[history]] · [[Архитектура роутинга]] · [[404 Routes]]
