# Хранение токенов и сессии

Выбор зависит от архитектуры входа, границ origin, необходимости SSR и срока жизни сессии. Для веб-приложения с серверной частью разумная отправная точка — серверная сессия или BFF. Сервер хранит токены доступа к upstream, браузер получает ограниченную сессионную cookie. [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

| Вариант | Свойства и меры |
| --- | --- |
| Cookie с `HttpOnly`, `Secure`, подходящим `SameSite` | `HttpOnly` ограничивает чтение cookie из JavaScript. Запросы со страницы по-прежнему могут использовать сессию. Для изменений состояния добавь CSRF-защиту. Сужай область cookie и сделай отзыв сессии на сервере |
| Access token в памяти | Перезагрузка сбрасывает токен. Выполняющийся код страницы может использовать параметры авторизации. Ограничивай жизненный цикл и область токена |
| `localStorage`, `sessionStorage`, IndexedDB | Доступны коду origin. Для идентификаторов сессии и долгоживущих секретов выбери архитектуру, где их не нужно держать в таком хранилище |

[OWASP HTML5 Security](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) · [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

```mermaid
flowchart LR
    Browser["Браузер · сессионная cookie"] --> BFF["BFF · сессия, права, CSRF"]
    BFF --> Tokens["Серверное хранилище токенов"]
    BFF --> Upstream["Защищённый API"]
```

При OAuth-входе используй поддерживаемую библиотеку, Authorization Code и PKCE согласно типу клиента. Проверь logout и переключение аккаунта, отзыв серверной сессии, разделение приватных кешей и отсутствие токенов в URL, клиентской телеметрии и статическом бандле. [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)

[[Session Based Authentication]] · [[CSRF (Web Security)|CSRF]] · [[BFF Backend For Frontend]]
