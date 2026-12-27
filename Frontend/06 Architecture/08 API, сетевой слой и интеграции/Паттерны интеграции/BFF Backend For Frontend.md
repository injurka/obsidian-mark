# Backend for Frontend (BFF)

BFF адаптирует API под потребности конкретного интерфейса или группы клиентов с общими требованиями. Это может быть выделенный сервис или отдельный набор серверных маршрутов в том же продукте. При наличии подходящего API прямой клиентский запрос сокращает число обслуживаемых границ. [Backends for Frontends, Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends)

```mermaid
flowchart LR
    Client["Страница книги"] --> BFF["Endpoint для экрана"]
    BFF --> Books["Книги · обязательные данные"]
    BFF --> Progress["Прогресс · данные сессии"]
    BFF --> Stats["Статистика · допускает отказ"]
```

Согласуй модель ответа с клиентом. Например, без книги весь экран покажет ошибку. При сбое статистики книга и прогресс останутся доступными, а блок статистики покажет отдельное состояние. Параллельная агрегация может убрать сетевой обмен из браузера, но нужно замерить критический путь, выделить бюджеты upstream и определить, где кешируются ответы.

BFF может вести сессию и хранить токены вызовов upstream на сервере. Браузер отправляет сессионную cookie, и сервер проверяет права на действие и ресурс. Для cookie-based записи нужна CSRF-защита. Кеширование приватных результатов учитывает область пользователя. GraphQL, REST и gRPC — отдельный выбор интерфейсов. [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

[[Token Storage]] · [[Timeout Strategy]] · [[Graceful Degradation]]
