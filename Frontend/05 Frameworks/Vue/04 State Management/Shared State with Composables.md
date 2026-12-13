---
type: note
tags:
  - vue/state
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Разделяемое состояние на композаблах

Композабл с `ref` на уровне модуля — самый дешёвый способ получить общий стор: без библиотеки, без плагина, без бойлерплейта. Работает это потому, что ES-модуль кэшируется: все импортёры получают один и тот же объект, а замыкание держит один и тот же `ref`. Опасность ровно там же, где сила: инстанс живёт на процесс, а не на приложение или на запрос.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6-rc (Vapor Mode), Pinia 4.1.0.

## Как это работает

```ts
// composables/useTheme.ts
import { ref, computed, watchEffect } from 'vue'

// ⚠️ module scope: один ref на весь бандл
const theme = ref<'light' | 'dark'>('light')

export function useTheme() {
  const isDark = computed(() => theme.value === 'dark')

  function toggle() {
    theme.value = theme.value === 'light' ? 'dark' : 'light'
  }

  watchEffect(() => {
    document.documentElement.dataset.theme = theme.value
  })

  return { theme, isDark, toggle }
}
```

Любой компонент, вызвавший `useTheme()`, читает и пишет один и тот же `theme`. Это уже стор: есть состояние, есть действия (`toggle`), есть производные (`isDark`). Отличие от Pinia только в инфраструктуре — нет `$id`, devtools, подписок и SSR-сериализации.

Схема: как module-scope `ref` становится стором и в каких четырёх местах такая конструкция ломается.

```mermaid
flowchart TD
  MOD["ref на уровне модуля"] --> CACHE["ES-модуль кэшируется один раз"]
  CACHE --> ONE["один ref на весь бандл"]
  ONE --> SH["все импортёры делят состояние"]
  SH --> RISK{"где ломается"}
  RISK --> R["SSR: утечка между запросами<br/>тесты: сброс без resetModules<br/>HMR: после правки два инстанса<br/>двойной модуль в бандле"]
  SH --> OK["годится: тема, локаль, сайдбар"]
  OK --> BAD["данные пользователя: нужна фабрика"]
  BAD --> F["createX() на вызов, provide или Pinia"]
```

## Фабрика vs синглтон

| | Синглтон (module scope) | Фабрика (`createX()`) |
|---|---|---|
| Инстансов | один на бандл | сколько вызовов — столько инстансов |
| Общий доступ | автоматически | нужно передать через `provide`/props |
| SSR | ❌ утечка между запросами | ✅ изоляция на запрос |
| Тесты | состояние протекает между тестами | чистый инстанс в каждом тесте |
| HMR | состояние теряется/дублируется | создаётся заново предсказуемо |

```ts
// ✅ фабрика: явное владение, изоляция
export function createThemeStore() {
  const theme = ref<'light' | 'dark'>('light')
  const toggle = () => { theme.value = theme.value === 'light' ? 'dark' : 'light' }
  return { theme, toggle }
}

// монтируем один раз на приложение
const themeStore = createThemeStore()
app.provide(themeKey, themeStore)
```

Правило: **синглтон — только для состояния, которое действительно одно на всё приложение и не содержит пользовательских данных** (тема, локаль, размер сайдбара). Всё, что зависит от пользователя или запроса, — фабрика.

## Пример: `useAuth`

```ts
// composables/useAuth.ts
import { ref, computed, readonly } from 'vue'

interface User {
  id: string
  name: string
  roles: string[]
}

const user = ref<User | null>(null)
const token = ref<string | null>(null)
const isLoading = ref(false)

export function useAuth() {
  const isLoggedIn = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.roles.includes('admin') ?? false)

  async function login(email: string, password: string) {
    isLoading.value = true
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (!res.ok) throw new Error('Неверные учётные данные')
      const data = (await res.json()) as { user: User; token: string }
      user.value = data.user
      token.value = data.token
    } finally {
      isLoading.value = false
    }
  }

  function logout() {
    user.value = null
    token.value = null
  }

  return {
    user: readonly(user),
    isLoggedIn,
    isAdmin,
    isLoading: readonly(isLoading),
    login,
    logout,
  }
}
```

Тот же код на Pinia отличался бы только обёрткой `defineStore` и наличием `$reset`/devtools. Пока сторов один-два, разница не окупается.

## Чем это опасно

### SSR: состояние протекает между запросами

На сервере модуль вычисляется один раз на процесс Node. Если в нём лежит `currentUser`, второй запрос увидит пользователя первого — классическая cross-request state pollution.

```ts
// ❌ на SSR пользователь из запроса №1 отрендерится в запросе №2
const currentUser = ref<User | null>(null)
export function useCurrentUser() { return currentUser }
```

```ts
// ✅ фабрика на запрос, монтируется в setup() серверного энтри
export function createUserState(initial: User | null = null) {
  return { currentUser: ref(initial) }
}
```

### Тесты: состояние не сбрасывается

Модуль кэшируется на весь файл тестов, поэтому `beforeEach` не вернёт исходное значение. Приходится вручную сбрасывать поля или использовать `vi.resetModules()` — оба варианта хрупкие.

```ts
// ❌ второй тест видит товары из первого
import { useCart } from '@/composables/useCart'
```

✅ Фабрика + `beforeEach(() => { store = createCartStore() })`.

### HMR: два инстанса вместо одного

При правке модуля Vite пересоздаёт его, и новый `ref` живёт отдельно от того, что уже захвачен старыми компонентами. До первого полного перезагрузa в приложении может быть два «стора». Pinia решает это через `acceptHMRUpdate` (см. [[Pinia]]).

### Дублирование модуля в бандле

Если пакет с композаблом подключён дважды (разные версии, `pnpm` без `dedupe`, микрофронтенд с общим runtime) — получите два независимых стора и баг «настройки не применяются».

## `effectScope`: управление временем жизни

Эффекты внутри композабла (`watch`, `watchEffect`, `computed`), созданные вне компонента, не привязываются ни к какому владельцу и **не освобождаются никогда**. Для этого есть `effectScope`.

```ts
import { effectScope, ref, watch, onScopeDispose } from 'vue'

export function createTicker() {
  const ticks = ref(0)
  const scope = effectScope()

  scope.run(() => {
    const id = setInterval(() => ticks.value++, 1000)
    // эффект живёт в scope и умрёт вместе с ним
    watch(ticks, (v) => console.log('tick', v))
    onScopeDispose(() => clearInterval(id))
  })

  return {
    ticks,
    stop: () => scope.stop(),
  }
}
```

- `effectScope(detached?: boolean)` — `detached: true` отвязывает scope от родительского, чтобы он не умер вместе с компонентом-создателем.
- `scope.run(fn)` — выполняет код внутри scope; все созданные эффекты регистрируются в нём.
- `scope.stop()` — останавливает все эффекты и вызывает `onScopeDispose`-колбэки.
- `getCurrentScope()` — проверить, есть ли активный scope (полезно в composable, чтобы не создавать утечку).

Внутри `<script setup>` scope создаётся автоматически и останавливается при размонтировании, поэтому там `effectScope` нужен редко. Он критичен для сторов-синглтонов, воркеров, плагинов и кода, живущего вне компонента.

## Когда переходить на Pinia

| Симптом | Пора в Pinia |
|---|---|
| Сторов больше 5–7 | да |
| Нужны devtools, time-travel, список сторов | да |
| Нужна SSR-гидрация через `pinia.state.value` | да |
| Нужны плагины: persist, undo/redo, логирование | да |
| Состояние содержит пользовательские данные и есть SSR | да (или фабрика + `provide`) |
| Нужны `$patch`, `$subscribe`, `$onAction` | да |
| Один-два простых стора, CSR-only | нет, хватит композабла |
| Нужен шаринг между Vue и не-Vue кодом (web components, виджеты) | нет, см. [[Nanostores]] |

Миграция почти механическая: тело композабла переносится в `defineStore('name', setup)`, набор возвращаемых значений остаётся тем же, потребители меняют импорт на `useXStore()`.

```ts
// было: composables/useCart.ts
// стало: stores/cart.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>([])
  const total = computed(() => items.value.reduce((s, i) => s + i.price * i.qty, 0))
  function add(item: CartItem) { items.value.push(item) }
  return { items, total, add }
})
```

## Связанное

- [[Composables (Vue Core)]]
- [[Stateful vs Stateless Composables]]
- [[Effect Scope & onScopeDispose]]
- [[Local State vs Provide, Inject vs Global]]
- [[Pinia]]
