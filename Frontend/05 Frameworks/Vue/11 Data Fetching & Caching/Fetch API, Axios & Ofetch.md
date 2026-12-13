---
type: note
tags:
  - vue/data
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Fetch API, Axios & Ofetch

> [!info] Актуально на декабрь 2026: нативный `fetch` (браузеры и Node 18+), axios 1.x, ofetch 1.x (входит в Nuxt 4.7).

Три уровня одного и того же: `fetch` — HTTP-примитив платформы, axios — исторический стандарт с интерсепторами, ofetch — обёртка над `fetch` с ретраями и хуками, которую Nuxt использует как `$fetch`. Выбор зависит не от «модности», а от того, кто обрабатывает ошибки, повторы и сериализацию.

## Нативный fetch

`fetch` не бросает исключение на 4xx/5xx: промис отклоняется **только** при сетевой ошибке (DNS, обрыв, CORS, abort). Ответ 404 или 500 — это успешно разрешённый промис с `response.ok === false`.

```ts
async function getUser(id: string, signal?: AbortSignal): Promise<User> {
  const res = await fetch(`/api/users/${id}`, {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (!res.ok) {
    // тело ошибки может быть HTML или пустым — читаем осторожно
    const payload = await res.text()
    throw new ApiError(res.status, payload)
  }

  return (await res.json()) as User
}
```

- `res.json()` парсит тело один раз; повторный вызов бросит `TypeError`.
- Отмена — `AbortController`; без него запрос живёт до ответа, даже если компонент уже размонтирован.
- Таймаута нет: нужен `AbortSignal.timeout(10_000)` или свой контроллер.

## Axios

Axios решает три вещи, которых нет в `fetch` из коробки: интерсепторы, автоматическое отклонение на не-2xx и трансформация JSON. Плата — лишние ~13 КБ gzip и свой слой ошибок.

```ts
import axios, { AxiosError } from 'axios'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 10_000,
  headers: { Accept: 'application/json' },
})

// токен подставляется в одном месте
http.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// единая обработка 401 и нормализация ошибок
http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      window.dispatchEvent(new CustomEvent('auth:expired'))
    }
    return Promise.reject(error)
  },
)

export async function getUser(id: string): Promise<User> {
  const { data } = await http.get<User>(`/users/${id}`)
  return data
}
```

- Отмена — тот же `AbortController`: `http.get(url, { signal })`. `CancelToken` устарел, не используй.
- `validateStatus` позволяет считать 404 нормальным ответом (`status < 500`), но обычно это лечится на уровне вызывающего кода.
- Интерсепторы — глобальные сайд-эффекты: логирование тела запроса в них легко утекает токенами.

## Ofetch

`ofetch` — тонкая обёртка над `fetch` с JSON-сериализацией, ретраями и хуками. В Nuxt она доступна как `$fetch` и лучше интегрирована с серверным рендерингом (относительные URL на сервере, cookie).

```ts
import { ofetch } from 'ofetch'

export const api = ofetch.create({
  baseURL: '/api',
  retry: 2,
  retryDelay: 300,       // экспоненциальная задержка между попытками
  timeout: 10_000,
  onRequest({ options }) {
    const token = localStorage.getItem('token')
    if (token) options.headers.set('Authorization', `Bearer ${token}`)
  },
  onResponseError({ response }) {
    if (response.status === 401) window.dispatchEvent(new CustomEvent('auth:expired'))
  },
})

export function getUser(id: string) {
  return api<User>(`/users/${id}`)
}
```

- `retry` повторяет запрос при сетевых ошибках и статусах из `retryStatusCodes`; тело `POST` повторяется тоже — не включай ретраи для неидемпотентных операций без ключа идемпотентности.
- `query: { page: 2, tags: ['a', 'b'] }` сериализуется в `?page=2&tags=a&tags=b`.
- Хуки: `onRequest`, `onRequestError`, `onResponse`, `onResponseError` — аналог интерсепторов, но без мутации глобального состояния.
- Ошибка — `FetchError` с полями `status`, `data`, `response`; не-2xx отклоняет промис (в отличие от `fetch`).

## Обёртка API-клиента

Что бы ни было под капотом, приложение должно общаться не с `fetch`, а с типизированным клиентом: одна точка для базового URL, токена, ошибок и логирования.

```ts
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly payload: unknown,
    message = `HTTP ${status}`,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...init.headers },
  })

  if (!res.ok) throw new ApiError(res.status, await res.text())
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
```

```ts
// ❌ const data = await res.json() — any молча уедет в шаблон

// ✅ проверка схемой на границе API
import { z } from 'zod'

const UserSchema = z.object({ id: z.string(), name: z.string() })

export async function getUser(id: string): Promise<z.infer<typeof UserSchema>> {
  const raw = await request<unknown>(`/users/${id}`)
  return UserSchema.parse(raw)
}
```

> [!warning] `as User` — это не проверка, а обещание компилятору. Для внешнего API (чужой сервис, публичный GraphQL) валидация схемой на границе дешевле, чем отладка `undefined is not a function` в шаблоне.

## Сравнение

| Свойство | `fetch` | axios | ofetch (`$fetch`) |
|---|---|---|---|
| Ошибка на 4xx/5xx | нет, только `res.ok` | да | да (`FetchError`) |
| Интерсепторы | нет (нужна обёртка) | да | хуки `onRequest`/`onResponse` |
| Ретраи | вручную | через адаптер/плагин | встроены (`retry`) |
| Отмена | `AbortController` | `signal` | `signal` |
| JSON | `res.json()` | автоматически | автоматически |
| SSR/Nuxt | относительные URL на сервере не работают | нужно настраивать baseURL | `$fetch` понимает контекст запроса |

## Схема: путь запроса

Схема показывает, что именно добавляет каждый слой: обёртка нормализует ошибки, клиент — адрес и токен, транспорт — повторы.

```mermaid
flowchart TD
  A["Компонент"] --> B["api-клиент: baseURL, токен, ApiError"]
  B --> C["транспорт: fetch, axios или ofetch"]
  C --> D{"Ответ 2xx?"}
  D -->|"да"| E["данные в типизированном виде"]
  D -->|"нет"| F["ApiError со статусом и телом"]
  F --> G["error в UI или обработчик 401"]
  C --> H["AbortSignal: отмена и таймаут"]
```

## Схема: ретраи ofetch

Схема — как выглядит ретрай: две неудачные попытки и успех. Для `POST` такой повтор создал бы вторую запись, поэтому ретраи включают только для идемпотентных запросов.

```mermaid
sequenceDiagram
    participant A as Клиент
    participant S as Сервер
    A->>S: GET /api/users/42
    S-->>A: 503 Service Unavailable
    Note over A: попытка 1, пауза 300 мс
    A->>S: GET /api/users/42
    S-->>A: 503 Service Unavailable
    Note over A: попытка 2, пауза 600 мс
    A->>S: GET /api/users/42
    S-->>A: 200 OK
    Note over A: данные уходят в кэш запросов
```

## Связанное

- [[Data Fetching Fundamentals]]
- [[TanStack Query (Vue Query)]]
- [[Nuxt Fetching (useFetch, useAsyncData)]]
- [[Mocking API (MSW)]]
- [[Error Handling (onErrorCaptured & app.config)]]
