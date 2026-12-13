---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Feature-Sliced Design (FSD) in Vue

Feature-Sliced Design — методология раскладки фронтенда по слоям, слайсам и сегментам с жёсткими правилами импортов. Она не зависит от фреймворка: Vue-проект получает те же правила, а Vue-специфика прячется в сегмент `ui` и `model`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Pinia 4.1.0, Vue Router 5.7.1. FSD — соглашение о структуре, а не библиотека; версии влияют только на содержимое сегментов.

## Слои, слайсы, сегменты

| Слой | Назначение | Примеры слайсов | Может импортировать |
|---|---|---|---|
| `app` | инициализация и провайдеры | `providers`, `styles`, `router` | всё |
| `pages` | экраны и маршруты | `home`, `user-profile` | widgets, features, entities, shared |
| `widgets` | крупные самостоятельные блоки | `header`, `cart-drawer` | features, entities, shared |
| `features` | действия пользователя | `auth-by-email`, `add-to-cart` | entities, shared |
| `entities` | доменные сущности | `user`, `product` | shared |
| `shared` | инфраструктура без домена | `ui`, `api`, `lib`, `config` | ничего выше |

**Слайс** — папка внутри слоя, названная по бизнес-смыслу (`auth-by-email`, а не `forms`). **Сегмент** — папка внутри слайса по техническому назначению:

| Сегмент | Что содержит |
|---|---|
| `ui` | Vue-компоненты и стили слайса |
| `model` | состояние, стор, композаблы, типы |
| `api` | запросы и маппинг ответов |
| `lib` | утилиты без побочных эффектов |
| `config` | константы и фичефлаги |

## Public API

Каждый слайс отдаёт наружу только то, что описано в его `index.ts`. Всё остальное — приватная реализация.

```ts
// entities/user/index.ts
export { default as UserCard } from './ui/UserCard.vue'
export { useUserStore } from './model/user.store'
export type { User, UserRole } from './model/types'
```

```ts
// ✅ потребитель не знает структуру слайса
import { UserCard, useUserStore, type User } from '@/entities/user'

// ❌ глубокий импорт ломает границу при первом же рефакторинге
import { useUserStore } from '@/entities/user/model/user.store'
```

Не используйте `export *`: он протекает внутренними типами, создаёт конфликты имён и мешает tree-shaking. Экспортируйте явно и только необходимое.

## Правила импортов

1. Слой импортирует только слои **ниже** себя.
2. Слайсы одного слоя не импортируют друг друга.
3. `shared` доступен всем слоям, а `app` не импортирует никто — это точка сборки.
4. Кросс-импорты (`@x`) допустимы как осознанное исключение, но должны быть явно разрешены в линтере, а не «по привычке».

Схема: разрешённое направление импортов; обратные стрелки — нарушение архитектуры.

```mermaid
flowchart TD
  A["app"] --> P["pages"]
  P --> W["widgets"]
  W --> F["features"]
  F --> E["entities"]
  E --> S["shared"]
  S --> X["внешние пакеты"]
  S -.->|"нельзя"| E
  E -.->|"нельзя"| F
```

Правила проверяются CI, а не памятью. Для ESLint 10 с плоским конфигом:

```js
// eslint.config.js
export default [
  {
    files: ['src/entities/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['@/features/**', '@/widgets/**', '@/pages/**', '@/app/**'],
          message: 'entities не импортирует слои выше',
        }],
      }],
    },
  },
]
```

## Пример структуры

```text
src/
├── app/
│   ├── main.ts
│   ├── providers/
│   │   ├── router.ts
│   │   └── pinia.ts
│   └── styles/
├── pages/
│   ├── home/
│   │   ├── index.ts
│   │   └── ui/HomePage.vue
│   └── user-profile/
│       ├── index.ts
│       ├── ui/UserProfilePage.vue
│       └── model/use-profile-page.ts
├── widgets/
│   └── header/
│       ├── index.ts
│       ├── ui/AppHeader.vue
│       └── model/use-header.ts
├── features/
│   ├── auth-by-email/
│   │   ├── index.ts
│   │   ├── ui/LoginForm.vue
│   │   ├── model/use-login.ts
│   │   └── api/login.ts
│   └── add-to-cart/
│       ├── index.ts
│       ├── ui/AddToCartButton.vue
│       └── model/use-add-to-cart.ts
├── entities/
│   ├── user/
│   │   ├── index.ts
│   │   ├── ui/UserCard.vue
│   │   ├── model/user.store.ts
│   │   ├── model/types.ts
│   │   └── api/user.api.ts
│   └── product/
│       ├── index.ts
│       └── ui/ProductCard.vue
└── shared/
    ├── api/http.ts
    ├── ui/Button.vue
    ├── lib/format-date.ts
    └── config/env.ts
```

## Когда FSD оправдан

| Признак | FSD уместен | FSD избыточен |
|---|---|---|
| Размер команды | 4+ разработчиков, параллельные задачи | 1–2 человека |
| Горизонт | продукт живёт годами | лендинг, MVP на месяц |
| Домен | много сущностей и сценариев | 3–5 экранов |
| Рост | новые фичи добавляются каждую неделю | интерфейс стабилен |
| Цена ошибки | конфликт импортов тормозит команду | скорость важнее структуры |

FSD — не цель, а лекарство от конкретной боли: неявных связей между частями приложения. Если боли нет, хватит слоёв из [[Application Architecture]] без полного набора соглашений.

## Типичные ошибки внедрения

- **Слайсы по типу файла.** `features/components`, `features/hooks` — это не FSD, а те же папки, переименованные в слои.
- **`shared/ui` как свалка.** В `shared` попадают карточки товара и формы входа. Примитивы без домена — да; бизнес-компоненты — в `entities` или `features`.
- **Обход public API.** Глубокие импорты появляются, как только линтер не настроен. Один `index.ts` без CI-правила не работает.
- **Страница-бог.** `pages/home` содержит всю логику и импортирует внутренности фич. Страница должна композировать публичные API, а не реализовывать сценарии.
- **Циклические связи сущностей.** `entities/user` импортирует `entities/order`, а `order` — `user`. Связь выносится в `features` или `widgets`, либо оформляется через `@x`.
- **Преждевременная церемония.** На старте создают 6 слоёв и 20 пустых слайсов. Слой добавляйте, когда появляется второй потребитель.
- **Разные соглашения в команде.** `UserCard.vue` и `user-card.vue`, `model` и `store` в одном проекте. Зафиксируйте правила в `CONTRIBUTING.md`.

## Связанное

- [[Application Architecture]]
- [[Smart vs Presentational Components]]
- [[Pinia]]
- [[Vue Router 5]]
- [[Monorepo (pnpm workspace, Turborepo)]]
