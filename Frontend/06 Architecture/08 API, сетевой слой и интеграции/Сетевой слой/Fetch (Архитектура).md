# Fetch API на границе приложения

`fetch()` возвращает `Response` после получения статуса и заголовков. HTTP-ответы `404` и `500` всё равно дают `Response`, поэтому проверяй `response.ok`. Ошибка сети, недоступность ответа по CORS и отмена могут отклонить промис. Парсинг и чтение тела имеют свои исходы. [MDN Using Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)

```mermaid
flowchart LR
    UI["Запрос сценария"] --> Client["HTTP-адаптер · сигнал и дедлайн"]
    Client --> Status{"Статус HTTP"}
    Status -->|Успех| Decode["Прочитать и проверить payload"]
    Status -->|Ошибка| Handle["Ошибка с кодом и контекстом"]
    Client -->|Сеть или отмена| Handle
```

## Фасад для JSON-ответа

```ts
class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

async function fetchJson<T>(
  url: string,
  decode: (payload: unknown) => T,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const { signal, timeoutMs = 8_000, ...init } = options
  const timeout = AbortSignal.timeout(timeoutMs)
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
  const response = await fetch(url, { ...init, signal: requestSignal })
  if (!response.ok) throw new HttpError(response.status)

  const payload: unknown = await response.json()
  return decode(payload)
}
```

Для `204`, файлов и потоков используй обработчик, соответствующий контракту. Проверь поддержку статических методов `AbortSignal` в браузерах и WebView проекта. Если upload-индикатор требует подтверждённого прогресса отправки, выбери транспорт, который предоставляет такой сигнал, например XHR. [MDN AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal)

[[Request Cancellation]] · [[Runtime Validation (API контракты)]] · [[Retry и Backoff]]
