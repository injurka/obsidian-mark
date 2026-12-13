---
type: note
tags:
  - vue/state
  - vue/state/pinia
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# pinia-plugin-persistedstate

Плагин сохраняет состояние выбранных сторов в `localStorage`/`sessionStorage`/куки и восстанавливает его при создании стора. Меньше 2 КБ в сжатом виде, конфигурируется через опцию `persist` в `defineStore`, есть Nuxt-модуль с SSR-поддержкой.

> [!info] Актуально на декабрь 2026: `pinia-plugin-persistedstate` 4.7.1, Pinia 4.1.0. В v4 опция `paths` заменена на `pick`/`omit`.

Схема: цикл persist — чтение хранилища в момент создания стора и запись при каждом изменении.

```mermaid
flowchart TD
  S["первый useStore()"] --> P{"есть опция persist"}
  P -->|"нет"| D["стор со значениями по умолчанию"]
  P -->|"да"| K["ключ: persist.key или store.$id"]
  K --> G["storage.getItem(key)"]
  G --> E{"строка найдена"}
  E -->|"нет"| D
  E -->|"да"| DE["deserialize: миграции и защита от битых данных"]
  DE --> PA["$patch — слияние, а не замена"]
  PA --> M["первый рендер уже с восстановленным состоянием"]
  M --> SUB["$subscribe пишет в storage на каждое изменение"]
  D --> SUB
  SUB --> W["другая вкладка: слушатель события storage вручную"]
```

## Установка

```bash
npm i pinia-plugin-persistedstate
```

```ts
// main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import App from './App.vue'

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

createApp(App).use(pinia).mount('#app')
```

```ts
// stores/settings.ts
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useSettingsStore = defineStore('settings', () => {
  const locale = ref('ru')
  const theme = ref<'light' | 'dark'>('light')
  return { locale, theme }
}, {
  persist: true, // ключ = $id = 'settings', storage = localStorage
})
```

У option store `persist` кладётся в объект рядом с `state`/`getters`/`actions`, у setup store — третьим аргументом `defineStore`.

## Опции `persist`

| Опция | Тип | По умолчанию | Назначение |
|---|---|---|---|
| `key` | `string` | `store.$id` | ключ в storage |
| `storage` | `StorageLike` | `localStorage` | хранилище: `getItem`/`setItem` |
| `serializer` | `{ serialize, deserialize }` | `JSON.stringify` / `destr` | сериализация |
| `pick` | `string[]` | `undefined` (всё) | какие пути сохранять |
| `omit` | `string[]` | `undefined` | какие пути исключить |
| `beforeHydrate` | `(ctx) => void` | — | хук до восстановления |
| `afterHydrate` | `(ctx) => void` | — | хук после восстановления |
| `debug` | `boolean` | `false` | логировать ошибки в консоль |

`pick`/`omit` принимают dot-notation пути; `pick: []` — не сохранять ничего, `omit: []` — сохранять всё.

```ts
persist: {
  key: 'app-settings',
  storage: sessionStorage,
  pick: ['locale', 'theme'],
  // или наоборот: omit: ['draft', 'searchQuery']
}
```

## Хранилища

`StorageLike` — это просто пара методов, поэтому подойдёт любой синхронный адаптер.

```ts
const cookieStorage = {
  getItem(key: string): string | null {
    const match = document.cookie.match(new RegExp(`(?:^|; )${key}=([^;]*)`))
    return match ? decodeURIComponent(match[1]) : null
  },
  setItem(key: string, value: string): void {
    document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`
  },
}
```

> [!warning] Хранилище обязано быть синхронным. IndexedDB и `fetch` не подойдут: плагин гидрирует стор синхронно в момент создания.

Куки ограничены ~4 КБ и уходят на сервер с каждым запросом — для больших сторов берите `localStorage`.

## Сериализатор

```ts
import { parse, stringify } from 'zipson'

persist: {
  key: 'big-cache',
  serializer: {
    serialize: stringify,
    deserialize: parse,
  },
}
```

Другой частый вариант — `superjson`, если в состоянии есть `Date`, `Map`, `Set`:

```ts
import superjson from 'superjson'

serializer: {
  serialize: (value) => superjson.stringify(value),
  deserialize: (value) => superjson.parse(value),
}
```

`deserialize` — единственное надёжное место для **миграций**: он получает сырую строку и может привести старую схему к новой до того, как плагин сделает `$patch`.

## Версионирование и миграции

У плагина нет встроенного поля `version`, поэтому версию кладут в само состояние и проверяют в десериализаторе.

```ts
const SCHEMA_VERSION = 2

type PersistedSettings = {
  v?: number
  locale?: string
  theme?: 'light' | 'dark'
  accent?: string
}

const settingsSerializer = {
  serialize: (state: unknown) => JSON.stringify({ ...(state as object), v: SCHEMA_VERSION }),
  deserialize: (raw: string) => {
    let data: PersistedSettings
    try {
      data = JSON.parse(raw)
    } catch {
      return {} // битые данные — начинаем с дефолтов
    }

    if ((data.v ?? 1) < 2) {
      // v1 → v2: тема хранилась строкой 'dark'/'light', добавился accent
      data.accent = data.accent ?? '#3b82f6'
    }
    delete data.v
    return data
  },
}

persist: {
  key: 'settings',
  serializer: settingsSerializer,
}
```

Если схема меняется несовместимо — меняйте `key` (`settings.v2`): старые данные останутся мусором, но приложение не упадёт.

## SSR и гидрация

На сервере `localStorage` не существует. Без Nuxt-модуля плагин нужно подключать только на клиенте:

```ts
// entry-client.ts
const pinia = createPinia()
pinia.use(piniaPluginPersistedstate) // только в браузере
```

Порядок при SSR такой:

1. Сервер отрендерил состояние по умолчанию и отдал HTML.
2. Клиент создаёт Pinia и гидрирует стор **из localStorage**.
3. Первый рендер компонентов использует уже восстановленное состояние.

Если восстановление сделать после монтирования, пользователь увидит мигание дефолтной темы (FOUC). Поэтому плагин гидрирует стор в момент `useStore()`, до первого рендера.

В Nuxt модуль сам ставит плагин и по умолчанию использует куки, чтобы состояние было доступно и серверу:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@pinia/nuxt', 'pinia-plugin-persistedstate/nuxt'],
})
```

Дефолты Nuxt-модуля отличаются от браузерных: `storage` — куки, `key` — `$id`, плюс учитывается `useCookie`. Подробнее про SSR-инстанс — [[SSR with Pinia]].

## Безопасность

> [!danger] Не храните в localStorage токены доступа, пароли, PII и данные платёжных карт. `localStorage` читается любым JS на странице: одна XSS-уязвимость или скомпрометированный npm-пакет — и токен утёк.

| Данные | Где хранить |
|---|---|
| access/refresh token | httpOnly + Secure + SameSite cookie, ставится сервером |
| профиль пользователя | память + повторный запрос при reload |
| тема, локаль, размер сайдбара | `localStorage` |
| черновик формы | `sessionStorage` (живёт до закрытия вкладки) |
| корзина гостя | `localStorage`, но без цен как источника истины |

Цены, роли и права в persisted-состоянии — это подсказка для UI, а не гарантия: сервер обязан перепроверять всё сам (см. [[Security: XSS, CSRF & CSP]]).

## Ограничения

- Сохраняется только `state`; getters и actions не сериализуются (и не должны).
- Восстанавливается через `$patch`, то есть **слиянием**: удалённые из схемы ключи останутся, если не почистить.
- Плагин не работает с асинхронными хранилищами.
- Несколько вкладок не синхронизируются автоматически — нужен слушатель `storage`:

```ts
window.addEventListener('storage', (e) => {
  if (e.key === 'settings' && e.newValue) {
    useSettingsStore().$patch(JSON.parse(e.newValue))
  }
})
```

## Свой плагин вместо библиотеки

Если нужен один стор и жёсткий контроль, хватит 20 строк (см. [[Store Plugins]]):

```ts
pinia.use(({ store, options }) => {
  const key = (options.persist as { key?: string } | undefined)?.key
  if (!key) return
  const raw = localStorage.getItem(key)
  if (raw) store.$patch(JSON.parse(raw))
  store.$subscribe((_m, state) => localStorage.setItem(key, JSON.stringify(state)), {
    detached: true,
  })
})
```

Библиотека оправдана, когда нужны `pick`/`omit`, миграции, Nuxt-модуль и поддержка нескольких хранилищ.

## Связанное

- [[Pinia]]
- [[Store Plugins]]
- [[SSR with Pinia]]
- [[Testing Pinia Stores]]
- [[Security: XSS, CSRF & CSP]]
