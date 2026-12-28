# MSW 2 и повторный запрос после ошибки

В компонентном тесте нужно получить 401 при отправке формы и 200 после исправления данных. Вместо подмены конкретного вызова Axios можно описать HTTP-ответы. Тогда замена Axios на `fetch` сохраняет смысл сценария, пока метод, адрес и ожидаемый контракт остаются прежними.

## Где работает перехватчик

В браузере MSW использует Service Worker. Перед запуском приложения в режиме разработки дождись `await worker.start()`, чтобы не отправить первый запрос раньше регистрации обработчиков. В Node.js используется `setupServer` из `msw/node`. Этот вариант перехватывает поддерживаемые запросы внутри процесса и не запускает отдельный сервер на порту.

```mermaid
sequenceDiagram
    participant C as Код приложения
    participant M as MSW
    participant H as Обработчики
    C->>M: POST /api/session
    M->>H: Подходят метод и URL
    H-->>C: Однократный ответ 401
    C->>M: Повторная отправка
    M->>H: Временный обработчик использован
    H-->>C: Базовый ответ 200
```

## Проверяемый пример для Node.js

Сохрани файл `session.mjs` в проекте с `msw@2.15.0` и запусти `node session.mjs`. Здесь используется синтаксис MSW 2. Старые примеры с `rest.post` и `res(ctx.status(...))` относятся к предыдущей ветке API.

```js
import assert from 'node:assert/strict'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

const url = 'https://catalog.test/api/session'
const server = setupServer(
  http.post(url, () => HttpResponse.json({ ok: true }))
)
server.listen({ onUnhandledRequest: 'error' })

try {
  server.use(http.post(url, () =>
    HttpResponse.json({ code: 'invalid' }, { status: 401 }),
    { once: true }
  ))
  const send = () => fetch(url, { method: 'POST' })
  const failed = await send()
  assert.equal(failed.status, 401)
  assert.equal((await failed.json()).code, 'invalid')
  const retried = await send()
  assert.equal(retried.status, 200)
  assert.deepEqual(await retried.json(), { ok: true })
} finally {
  server.resetHandlers()
  server.close()
}
```

Сначала определён базовый успешный ответ. Установленный через `server.use` обработчик имеет приоритет и действует один раз. Важно, что возвращается **HTTP-статус** 401. Строка `"401"` внутри тела сама по себе не изменит статус. Проверка сверяет и тело, и статус.

## Встраивание в набор тестов

- `beforeAll` включает перехват. Режим `onUnhandledRequest: 'error'` помогает заметить запросы, для которых забыта подмена.
- Каждый тест задаёт только отличия от основного сценария. После теста `server.resetHandlers()` убирает добавленные правила. Если обработчик замыкает изменяемую коллекцию, её нужно сбросить отдельно.
- `afterAll` вызывает `server.close()`. Не меняй общие обработчики одновременно в нескольких параллельных тестах без изоляции.

В Vitest такой сервер работает в процессе, где запущен код с `fetch`. Он не перехватит автоматически браузерный запрос в другом процессе Playwright. Для браузера выбери `setupWorker` или [[E2E (Playwright, Cypress)|перехват Playwright]].

Для проверки контракта с настоящим сервером нужен отдельный шаг. Обработчик MSW подтверждает только реакцию клиента на описанные ответы.

[[API Mocking]] · [[Testing Library]] · [[Test Environments]] · [MSW · переход на версию 2](https://mswjs.io/docs/migrations/1.x-to-2.x/)
