# Same-Origin Policy

Origin обычного HTTP-адреса определяется схемой, хостом и эффективным портом. Для страницы `https://shop.example.com/catalog` получаются такие сравнения.

| Адрес | Тот же origin | Причина |
| --- | --- | --- |
| `https://shop.example.com:443/cart` | Да | Порт HTTPS по умолчанию, путь роли не играет |
| `https://api.example.com/catalog` | Нет | Другой хост |
| `https://shop.example.com:8443/cart` | Нет | Другой порт |
| `http://shop.example.com/cart` | Нет | Другая схема |

## Что ограничено

Скрипт магазина обычно не может прочитать DOM чужого фрейма и его хранилище. При обращении к другому origin через `fetch` для чтения ответа нужны разрешения [[CORS (Безопасность и приватность)|CORS]]. При этом изображение с CDN часто можно показать в `img` без доступа к его пикселям через canvas.

Отправка некоторых межсайтовых форм возможна, даже когда чтение ответа запрещено. Поэтому операции изменения состояния требуют отдельной защиты от [[CSRF (Уязвимости Web)|CSRF]].

## Origin и site

`shop.example.com` и `api.example.com` под HTTPS относятся к одному сайту, хотя имеют разные origin. Для [[Cookies: Secure, HttpOnly, SameSite|SameSite]] важна граница сайта, для доступа к DOM — граница origin.

Если окно оплаты сообщает результат через `postMessage`, укажи точный `targetOrigin`, проверь `event.origin`, ожидаемое окно `event.source` и форму сообщения. Статус платежа подтверждай на сервере.

[MDN о Same-Origin Policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy) · [OWASP о межоконных сообщениях](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)
