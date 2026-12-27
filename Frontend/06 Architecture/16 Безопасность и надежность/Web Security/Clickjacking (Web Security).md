# Защита от clickjacking

Определи, какие страницы продукта могут встраиваться. Для маршрутов с чувствительными действиями часто подходит `Content-Security-Policy: frame-ancestors 'none'`. Когда встраивание необходимо, укажи минимальный список допустимых origin или `'self'`. Браузер проверяет всю цепочку родительских страниц. [MDN frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)

```mermaid
flowchart LR
    Page["Ответ защищённой страницы"] --> Browser{"Разрешена цепочка frame ancestors?"}
    Browser -->|Да| Display["Показать встроенную страницу"]
    Browser -->|Нет| Block["Заблокировать встраивание"]
```

Передавай политику заголовком HTTP. Для прежних клиентов при необходимости используй согласованный `X-Frame-Options: DENY` или `SAMEORIGIN`. Если нужны доверенные партнёры из другого origin, зафиксируй свойство маршрута и проверь поддерживаемые браузеры. Для защищённого действия приложению также нужны проверка прав и CSRF-защита.

[[Content Security Policy]] · [[Security Headers]] · [[CSRF (Web Security)|CSRF]]
