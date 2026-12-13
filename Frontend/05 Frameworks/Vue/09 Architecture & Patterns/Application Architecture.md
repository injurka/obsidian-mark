---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Application Architecture

Архитектура Vue-приложения — это не набор папок, а правила, по которым модули знают друг о друге. Если правило одно — «импортировать можно откуда угодно», — через год проект превращается в `components/` на триста файлов, циклические импорты и общий стор, который знает про всё.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode), Pinia 4.1.0, Vue Router 5.7.1.

## Слои

Рабочая схема для среднего и крупного SPA. Названия те же, что в [[Feature-Sliced Design (FSD) in Vue]], но пользоваться ей можно без FSD-бюрократии: важен порядок зависимостей, а не термины.

| Слой | Отвечает за | Пример | Может импортировать |
|---|---|---|---|
| `app` | инициализация, провайдеры, глобальные стили | `main.ts`, `providers/` | все слои |
| `pages` | маршрут и композиция страницы | `UserProfilePage.vue` | widgets, features, entities, shared |
| `widgets` | самостоятельный блок интерфейса | `AppHeader`, `CartDrawer` | features, entities, shared |
| `features` | действие пользователя | `auth-by-email`, `add-to-cart` | entities, shared |
| `entities` | доменная сущность: тип, стор, API | `user`, `product` | shared |
| `shared` | инфраструктура без бизнес-знания | `ui/Button`, `api/http` | ничего выше |

Схема: направление зависимостей — только сверху вниз; стрелка означает «имеет право импортировать».

```mermaid
flowchart TD
  A["app: createApp, router, pinia, плагины"] --> P["pages: маршруты и композиция"]
  P --> W["widgets: шапка, корзина, лента"]
  W --> F["features: вход, фильтр, оформление"]
  F --> E["entities: user, product, order"]
  E --> S["shared: ui, api, lib, config"]
```

## Правило зависимостей

Импорт идёт **внутрь** — от внешнего слоя к внутреннему. Обратное направление ломает всё: `entities/user` не может знать про `pages`, иначе сущность нельзя переиспользовать и протестировать отдельно.

Три запрета, которые дают 90% пользы:

1. Нижний слой не импортирует верхний (`shared` → `entities` запрещено).
2. Слайсы одного слоя не импортируют друг друга напрямую (`features/login` → `features/signup` запрещено; общее выносится в `entities` или `shared`).
3. Глубокие импорты в чужой слайс запрещены — только через его `index.ts`.

```ts
// ❌ знание о внутреннем устройстве чужого слайса
import { useUserStore } from '@/entities/user/model/user.store'

// ✅ публичный контракт слайса
import { useUserStore, UserCard } from '@/entities/user'
```

## Структура папок

```text
src/
├── app/
│   ├── main.ts
│   ├── providers/            # router, pinia, i18n, Sentry
│   └── styles/
├── pages/
│   └── user-profile/
│       ├── index.ts          # public API страницы
│       ├── ui/UserProfilePage.vue
│       └── model/use-profile-page.ts
├── widgets/
│   └── header/
│       ├── index.ts
│       └── ui/AppHeader.vue
├── features/
│   └── auth-by-email/
│       ├── index.ts
│       ├── ui/LoginForm.vue
│       ├── model/use-login.ts
│       └── api/login.ts
├── entities/
│   └── user/
│       ├── index.ts
│       ├── ui/UserCard.vue
│       ├── model/user.store.ts
│       ├── model/types.ts
│       └── api/user.api.ts
└── shared/
    ├── api/http.ts
    ├── ui/Button.vue
    ├── lib/format-date.ts
    └── config/env.ts
```

Слайс = папка верхнего уровня внутри слоя (`user`, `auth-by-email`). Сегмент = папка внутри слайса: `ui`, `model`, `api`, `lib`, `config`. Такой шаблон предсказуем: любой разработчик знает, где искать компонент, стор и запрос.

## Где живёт API-клиент

Транспорт — один на приложение, в `shared/api`. Он не знает про сущности: только базовый URL, заголовки, разбор ошибок.

```ts
// shared/api/http.ts
const BASE_URL = import.meta.env.VITE_API_URL ?? '/api'

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly payload?: unknown,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  })

  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new HttpError(response.status, `HTTP ${response.status}`, payload)
  }

  return response.status === 204 ? (undefined as T) : response.json() as Promise<T>
}
```

Эндпоинты живут рядом с сущностью, которой принадлежат, и используют общий транспорт.

```ts
// entities/user/api/user.api.ts
import { http } from '@/shared/api/http'
import type { User } from '../model/types'

export const userApi = {
  byId: (id: string) => http<User>(`/users/${id}`),
  update: (id: string, patch: Partial<User>) =>
    http<User>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
}
```

Компонент не вызывает `fetch` напрямую: иначе базовый URL, токен и обработка 401 расползаются по десяткам файлов.

## Где живут сторы

Стор принадлежит тому слайсу, чьи данные хранит: `entities/user/model/user.store.ts`, а не `src/stores/`. Папка `stores/` — тот же «компонентный склад», только для состояния.

```ts
// entities/user/model/user.store.ts
import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { User } from './types'
import { userApi } from '../api/user.api'

export const useUserStore = defineStore('user', () => {
  const current = ref<User | null>(null)
  const loading = ref(false)

  async function load(id: string) {
    loading.value = true
    try {
      current.value = await userApi.byId(id)
    } finally {
      loading.value = false
    }
  }

  return { current, loading, load }
})
```

- Состояние страницы (выбранная вкладка, черновик фильтра) — в `pages/*/model`, не в глобальном сторе.
- Серверные данные — в сторе сущности или в кэше вроде TanStack Query; не дублируйте одно и то же в двух местах.
- Стор не импортирует компоненты и не знает про router; навигацию инициирует слой выше.

## Как не превратить проект в «папку components»

| ❌ Плохо | ✅ Хорошо |
|---|---|
| `src/components/` для всего | `shared/ui` — примитивы, `features/*/ui` — сценарии |
| компонент сам делает `fetch` и читает router | данные приходят из модели/контейнера, навигация — событием |
| один `useAppStore` на всё приложение | стор у сущности, состояние страницы — локально |
| импорт `@/entities/user/model/user.store` | импорт `@/entities/user` через `index.ts` |
| «общий» модуль, который импортируют все | `shared` без знания о домене, зависимости вниз |

Проверка границ автоматизируется: `eslint-plugin-boundaries` или `dependency-cruiser` запрещают импорт снизу вверх и глубокие импорты. Правило, которое не проверяется CI, через месяц перестаёт существовать.

## Карта раздела

[[MOC 09 Architecture]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

## Практика

**Упражнение.** Аудит границ слоёв на своём репозитории — 30–40 минут.

- Шаги:
  1. Снять baseline: `npx depcruise src --output-type err` (или `npx madge --circular --extensions ts,vue src`) и выписать циклы и импорты снизу вверх.
  2. Заполнить таблицу по пяти самым «тяжёлым» модулям: кто их импортирует и что импортируют они.
  3. Добавить в `.dependency-cruiser.js` правила `no-upward` (`shared` → `entities|features|pages` запрещено) и `no-deep-import` (`@/entities/*/model/*` запрещено).
  4. Починить два-три нарушения: общее вынести в `shared`, доступ к слайсу — только через его `index.ts`.
- Критерий готовности:
  - [ ] Отчёт до правки содержит нарушения, после — ноль.
  - [ ] Искусственный импорт `@/pages/...` внутри `shared` валит проверку.
  - [ ] `features/*` не импортируют друг друга напрямую.

**Вопросы для самопроверки.**

1. **Базовый.** Почему `shared` не должен знать про `entities`?
   <details><summary>Ответ</summary>

   `shared` — инфраструктура без бизнес-знания. Если он импортирует сущность, её нельзя переиспользовать в другом домене, а тесты `shared` начинают тянуть стор и API. Направление зависимостей всегда внутрь: от `pages` к `shared`, не наоборот.
   </details>

2. **Средний.** Чем `src/stores/` хуже стора рядом с сущностью?
   <details><summary>Ответ</summary>

   Папка `stores/` собирает состояние всех доменов в одном месте, и границы владения теряются: `user`, `cart` и `ui` лежат рядом и начинают импортировать друг друга. Стор в `entities/user/model` живёт по тем же правилам, что и остальной слайс, и удаляется вместе с сущностью.
   </details>

3. **Сложный.** Как сделать правило живым, а не «написанным в README»?
   <details><summary>Ответ</summary>

   Правило должно падать в CI на реальном импорте: добавить проверку в пайплайн и негативный тест — фикстуру с заведомым нарушением, на которой линтер обязан выдать ошибку. Если правило нельзя проверить автоматически, через месяц оно исчезнет при первом дедлайне.
   </details>

## Связанное

- [[Feature-Sliced Design (FSD) in Vue]]
- [[Smart vs Presentational Components]]
- [[Pinia]]
- [[Vue Router 5]]
- [[Dependency Injection (Provide, Inject Pattern)]]
