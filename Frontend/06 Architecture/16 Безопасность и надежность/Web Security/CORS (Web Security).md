# CORS — доступ к ответу другого origin

Origin определяется схемой, хостом и портом. CORS-заголовки сообщают браузеру, какому origin можно передать ответ. Для запросов вне safelist браузер предварительно проверяет разрешения через `OPTIONS`. Запросы из safelist могут попасть на сервер напрямую. Серверные проверки аутентификации, авторизации и CSRF действуют независимо от этого механизма. [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)

## Нужные настройки

| Сценарий | Политика |
| --- | --- |
| Открытый публичный API без credentials | Допустимо `Access-Control-Allow-Origin: *`, если API осознанно доступен любому origin |
| Разрешённые клиенты с cookie | Явный разрешённый origin, `Access-Control-Allow-Credentials: true`, согласованный режим `credentials` и подходящая политика cookie |
| Ответ зависит от Origin | `Vary: Origin` для корректного разделения в HTTP-кешах |
| Клиенту нужен ETag или Retry-After | Для cross-origin чтения перечисли нужные заголовки в `Access-Control-Expose-Headers` |

Same-origin прокси при разработке меняет границу запроса для браузера. Отдельно запусти интеграционную проверку production-конфигурации из разрешённого origin и проверь preflight, обработку ошибок API и кеширование.

[[CSRF (Web Security)|CSRF]] · [[Fetch (Архитектура)|Fetch]] · [[HTTP Cache]]
