---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Mocking API (MSW)

Mock Service Worker перехватывает запросы на уровне сети, а не модулей: приложение вызывает настоящий `fetch`/`axios`, но запрос уходит в обработчик. Одни и те же handlers работают в Vitest, в браузере разработчика, в Storybook и в E2E.

> [!info] Актуально на декабрь 2026: MSW 3.0.10. Обработчики описываются через `http.*` и `HttpResponse`; старые `rest`/`ctx` из MSW 1 не поддерживаются.

## Почему MSW, а не мок модуля

| | MSW | `vi.mock('./api')` |
|---|---|---|
| Уровень подмены | сеть (`fetch`, XHR) | модуль-импорт |
| Что проверяет тест | реальный клиент, статусы, сериализацию | поведение мока |
| Переиспользование | тесты + браузер + Storybook | только тесты |
| Ошибки и задержки | `HttpResponse.error()`, `delay()` | вручную |

Мокайте сеть через MSW, а `vi.mock` оставьте для модулей без сетевой границы: аналитика, обёртки `localStorage`, нативные плагины.

Схема: перехват запроса — приложение думает, что говорит с сервером, но отвечает обработчик MSW.

```mermaid
sequenceDiagram
  participant C as Компонент
  participant H as fetch или axios
  participant M as MSW worker или setupServer
  participant S as Сервер
  C->>H: запрос к API
  H->>M: перехват на уровне сети
  alt обработчик найден
    M-->>H: HttpResponse.json или error
  else обработчика нет
    M->>S: запрос уходит в сеть
    S-->>M: реальный ответ
    M-->>H: ответ как есть
  end
  H-->>C: Response и разбор JSON
  Note over C,M: приложение не знает, что ответил мок
```

## Установка

```bash
npm i -D msw
npx msw init public/ --save   # service worker для браузера
```

Для Node ничего инициализировать не нужно — используется `setupServer` на перехватчиках `@mswjs/interceptors`.

## Handlers

```ts
// src/mocks/handlers.ts
import { delay, http, HttpResponse } from 'msw'
import { users } from './fixtures'

const API = 'http://localhost:3000/api'

export const handlers = [
  http.get(`${API}/users`, async ({ request }) => {
    const page = Number(new URL(request.url).searchParams.get('page') ?? '1')
    const start = (page - 1) * 10

    await delay(50) // реалистичная задержка вместо мгновенного ответа
    return HttpResponse.json({ items: users.slice(start, start + 10), total: users.length })
  }),

  http.post(`${API}/login`, async ({ request }) => {
    const { password } = (await request.json()) as { password: string }

    return password === 'secret'
      ? HttpResponse.json({ token: 'jwt-token' })
      : HttpResponse.json({ message: 'Неверный пароль' }, { status: 401 })
  }),
]
```

В резолвере доступны `request`, `params` (для `'/api/users/:id'`), `cookies`, `requestId`. Вернуть можно `HttpResponse.json()`, `.text()`, `.error()` или обычный `Response`.

> [!warning] Относительные URL (`'/api/users'`) резолвятся от `location.origin`, а в Node его нет. В тестах задавайте абсолютный базовый URL, иначе запрос не совпадёт с обработчиком.

## setupServer в Node

```ts
// src/mocks/server.ts
import { setupServer } from 'msw/node'
import { handlers } from './handlers'

export const server = setupServer(...handlers)
```

```ts
// tests/setup.ts
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from '@/mocks/server'

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
```

`onUnhandledRequest: 'error'` обязателен: незамоканный запрос должен валить тест, а не молча ходить в сеть. `resetHandlers()` снимает `server.use`-переопределения, `close()` возвращает нативные перехватчики.

## setupWorker в браузере

```ts
// src/mocks/browser.ts
import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'

export const worker = setupWorker(...handlers)
```

```ts
// src/main.ts
if (import.meta.env.DEV && import.meta.env.VITE_MSW === 'on') {
  const { worker } = await import('./mocks/browser')
  await worker.start({ onUnhandledRequest: 'bypass' })
}

createApp(App).use(router).mount('#app')
```

Флаг `VITE_MSW=on` не даёт мокам попасть в прод-сборку. В Storybook `worker.start()` вызывают в `.storybook/preview.ts`, переиспользуя те же handlers.

## Фикстуры

```ts
// src/mocks/fixtures.ts
import type { User } from '@/api/types'

export const users: User[] = [
  { id: 1, name: 'Аня', email: 'anya@example.com' },
  { id: 2, name: 'Борис', email: 'boris@example.com' },
]

export const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 99,
  name: 'Тестовый',
  email: 'test@example.com',
  ...overrides,
})
```

Фикстуры держите типизированными рядом с типами API: смена поля на бэкенде всплывёт в тестах, а не в проде.

## Переопределение в тесте

```ts
server.use(
  http.get('http://localhost:3000/api/users', () =>
    HttpResponse.json({ items: [], total: 0 }),
  ),
)
```

`server.use` добавляет обработчик в начало списка и действует до `resetHandlers()` в `afterEach`, поэтому порядок тестов не важен. Опция `{ once: true }` — одноразовое переопределение: «первый запрос упал, второй успешен».

## Ошибки и задержки

```ts
http.get(`${API}/users`, () => HttpResponse.json({ message: 'Нет доступа' }, { status: 503 }))
http.get(`${API}/slow`, async () => {
  await delay('infinite') // состояние загрузки не завершится — удобно для скелетонов
  return HttpResponse.json({})
})
http.get(`${API}/offline`, () => HttpResponse.error())
```

`delay()` без аргумента — реалистичные 100–400 мс, `delay(2000)` — конкретная задержка. `HttpResponse.error()` имитирует сетевой сбой (`TypeError: Failed to fetch`), а не HTTP-статус: это разные ветки обработки ошибок.

## MSW и Playwright

Для E2E обычно достаточно `page.route` — ответ меняется на лету, всё в одном процессе:

```ts
await page.route('**/api/users', (route) =>
  route.fulfill({ status: 200, json: { items: [], total: 0 } }),
)
```

Переиспользовать handlers можно, но не через `page.evaluate` — функции из Node в страницу не сериализуются. Заложите сценарии в обработчики и переключайте их через URL:

```ts
http.get(`${API}/users`, ({ request }) => {
  const scenario = new URL(request.url).searchParams.get('scenario')
  if (scenario === 'empty') return HttpResponse.json({ items: [], total: 0 })
  return HttpResponse.json({ items: users, total: users.length })
})
```

```ts
await page.goto('/users?scenario=empty')
await expect(page.getByRole('listitem')).toHaveCount(0)
```

## Пример: компонент + MSW

```vue
<!-- src/components/UserList.vue -->
<script setup lang="ts">
import { onMounted, ref } from 'vue'

type User = { id: number; name: string }

const users = ref<User[]>([])
const error = ref('')

onMounted(async () => {
  const res = await fetch('http://localhost:3000/api/users')
  if (!res.ok) {
    error.value = 'Не удалось загрузить список'
    return
  }
  users.value = ((await res.json()) as { items: User[] }).items
})
</script>

<template>
  <p v-if="error" role="alert">{{ error }}</p>
  <ul v-else>
    <li v-for="user in users" :key="user.id">{{ user.name }}</li>
  </ul>
</template>
```

```ts
// src/components/UserList.spec.ts
import { flushPromises, mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '@/mocks/server'
import { makeUser } from '@/mocks/fixtures'
import UserList from './UserList.vue'

test('рендерит пользователей из API', async () => {
  server.use(
    http.get('http://localhost:3000/api/users', () =>
      HttpResponse.json({ items: [makeUser({ name: 'Аня' })], total: 1 }),
    ),
  )

  const wrapper = mount(UserList)
  await flushPromises()

  expect(wrapper.findAll('li')).toHaveLength(1)
  expect(wrapper.get('li').text()).toBe('Аня')
})

test('показывает ошибку при 503', async () => {
  server.use(http.get('http://localhost:3000/api/users', () => HttpResponse.json({}, { status: 503 })))

  const wrapper = mount(UserList)
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось')
})
```

## Подводные камни

- **Service worker и HTTPS.** В браузере `worker.start()` требует secure context (кроме `localhost`).
- **Только `fetch`/XHR.** WebSocket и `EventSource` MSW не перехватывает.
- **CORS.** В браузере ответы воркера должны содержать нужные заголовки; в Node CORS не проверяется.
- **Порядок handlers.** Первый совпавший выигрывает; `server.use` добавляет обработчик в начало.

## Связанное

- [[Vitest]]
- [[Component Testing]]
- [[E2E Testing (Playwright, Cypress)]]
- [[Data Fetching Fundamentals]]
- [[Fetch API, Axios & Ofetch]]
