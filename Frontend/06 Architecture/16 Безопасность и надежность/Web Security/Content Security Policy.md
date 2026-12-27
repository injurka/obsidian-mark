# Content Security Policy (CSP)

CSP задаёт набор ограничений браузера для документа. Например, `script-src` управляет исполнением скриптов, `connect-src` — сетевыми назначениями приложения, `frame-ancestors` — встраиванием документа в другие страницы. Политика дополняет безопасный рендеринг, кодирование и санитизацию HTML. [OWASP Content Security Policy](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)

```mermaid
flowchart LR
    Server["Сервер · HTML и CSP-заголовок"] --> Browser["Браузер применяет директивы"]
    Browser --> Check{"Ресурс попадает под разрешение?"}
    Check -->|Да| Load["Загрузка или выполнение"]
    Check -->|Нет| Report["Блокировка · отчёт при настройке"]
```

## Внедрение

1. Определи нужные источники по типам ресурсов. Для скриптов рассмотри строгую политику с nonce или хешами. Для SSR с nonce генерируй его для каждого ответа и согласуй HTML с заголовком. Для заранее собранной статики можно управлять хешами содержимого.
2. Начни с `Content-Security-Policy-Report-Only`, если сначала нужно проверить совместимость. После устранения ложных блокировок выпускай исполняемую политику. Ограничь чувствительные данные в отчётах.
3. Проверь ленивые чанки, внешний мониторинг, hydration, плагины и встраивание в допустимые origin. `frame-ancestors` передавай в HTTP-заголовке. [MDN frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)

[[XSS (Web Security)|XSS]] · [[Trusted Types]] · [[Subresource Integrity]] · [[Clickjacking (Web Security)|Clickjacking]]
