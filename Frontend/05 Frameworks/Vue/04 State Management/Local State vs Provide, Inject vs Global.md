---
type: note
tags:
  - vue/state
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Локальное состояние, provide/inject и глобальные синглтоны

Три уровня хранения с разной ценой: `ref` в компоненте (ноль связности), `provide`/`inject` (связность внутри поддерева), глобальный стор (связность через всё приложение). Выбор уровня определяет, насколько больно будет тестировать, рендерить на сервере и переиспользовать код.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6-rc (Vapor Mode), Pinia 4.1.0.

Схема: четыре уровня хранения — от `ref` в компоненте до синглтона вне Vue; выбор идёт сверху вниз до первого подходящего, а справа отмечена цена уровня при SSR.

```mermaid
flowchart TD
  S["где должно<br/>жить состояние"] --> L1["одному компоненту?"]
  L1 -->|"да"| R1["ref или reactive<br/>в setup"]
  L1 -->|"нет"| L2["поддереву,<br/>не приложению?"]
  L2 -->|"да"| R2["provide и inject,<br/>ключ Symbol"]
  L2 -->|"нет"| L3["разным веткам,<br/>переживает навигацию?"]
  L3 -->|"да"| R3["Pinia,<br/>фабрика на запрос"]
  L3 -->|"нет"| R4["модульный<br/>синглтон"]
  R1 --> S1["SSR: копия<br/>на рендер"]
  R2 --> S2["SSR: привязано<br/>к app"]
  R3 --> S3["SSR: изоляция<br/>фабрикой"]
  R4 --> S4["SSR: общий,<br/>утечка"]
```

## Уровень 1: `ref` в компоненте

`ref` достаточно, когда состояние не покидает компонент: значения полей, открыт ли попап, индекс активной вкладки, результат локального вычисления.

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'

const step = ref(1)
const email = ref('')
const canGoNext = computed(() => email.value.includes('@'))

function next() {
  if (canGoNext.value) step.value++
}
</script>
```

Признаки, что пора поднимать состояние выше:

- родителю нужно знать о значении (значит, `emit` или `v-model` с `defineModel`);
- братьям/сёстрам нужны те же данные;
- компонент размонтируется, а данные должны остаться (тогда не `ref`, а стор).

## Уровень 2: `provide` / `inject`

`provide` доступен **потомкам по дереву компонентов**, а не по импортам: значение не протекает в соседние ветки и не требует глобального модуля. Поиск идёт вверх по цепочке родителей до первого совпадения — ближайший провайдер «затеняет» верхние.

### Symbol-ключи

❌ Строковые ключи конфликтуют между библиотеками и не типизируются.

```ts
// ❌ два провайдера с ключом 'config' молча перекроют друг друга
provide('config', appConfig)
```

✅ Ключ — `Symbol`, экспортируемый из отдельного модуля.

```ts
// injection-keys.ts
import type { InjectionKey, Ref } from 'vue'

export interface ThemeApi {
  theme: Ref<'light' | 'dark'>
  toggle: () => void
}

export const themeKey: InjectionKey<ThemeApi> = Symbol('theme')
```

`InjectionKey<T>` связывает тип провайдера и потребителя: если структура расходится, ошибка будет на этапе компиляции, а не в рантайме.

### Провайдер и потребитель

```vue
<!-- ThemeProvider.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue'
import { themeKey } from './injection-keys'

const theme = ref<'light' | 'dark'>('light')
const toggle = () => {
  theme.value = theme.value === 'light' ? 'dark' : 'light'
}

// предоставляем ref — потребители получат реактивность
provide(themeKey, { theme, toggle })
</script>

<template>
  <slot />
</template>
```

```vue
<!-- ThemeToggle.vue -->
<script setup lang="ts">
import { inject } from 'vue'
import { themeKey } from './injection-keys'

const { theme, toggle } = inject(themeKey)!
</script>

<template>
  <button @click="toggle">{{ theme }}</button>
</template>
```

### Дефолты и фабрики

```ts
// простое значение по умолчанию
const theme = inject(themeKey, { theme: ref('light'), toggle: () => {} })

// фабрика: новый объект на каждый компонент, а не общий на всех
const state = inject(stateKey, () => ({ count: ref(0) }), true)
```

Третий аргумент `true` (`treatDefaultAsFactory`) обязателен, иначе Vue вернёт саму функцию. Дефолт-объект без фабрики — ловушка: все потребители получат одну и ту же ссылку.

### Реактивность

`provide` не делает значение реактивным сам по себе — реактивность приходит из переданного `ref`/`reactive`/`computed`. Если нужно запретить потомкам мутировать напрямую, отдавайте `readonly`:

```ts
import { provide, readonly, ref } from 'vue'

const count = ref(0)
provide(countKey, {
  count: readonly(count), // читать можно, менять — только через action
  increment: () => count.value++,
})
```

Для «вычисляемого» API удобно отдавать `computed` вместо `ref` — потребитель не сможет записать значение.

### App-level provide

```ts
const app = createApp(App)
app.provide(routerKey, router) // доступно всем компонентам
```

Вне `setup()` инжект доступен через `app.runWithContext(() => inject(key))` (Vue 3.3+).

## Уровень 3: глобальный стор (Pinia)

Pinia нужна, когда состояние:

- нужно в разных ветках дерева (layout, страницы, виджеты);
- должно переживать навигацию;
- требует devtools, time-travel, плагинов (persist, undo);
- сериализуется на сервере и гидратируется на клиенте.

```ts
// stores/auth.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const isLoggedIn = computed(() => user.value !== null)

  async function login(email: string, password: string) {
    user.value = await api.login(email, password)
  }

  return { user, isLoggedIn, login }
})
```

Десяток глобальных сторов — норма. Сотня — признак того, что локальное состояние утащили наверх.

## Уровень 4: глобальные синглтоны вне Vue

Модульная переменная или сервис-класс, которые живут вне реактивной системы:

```ts
// services/analytics.ts
class Analytics {
  private queue: Event[] = []
  track(event: Event) {
    this.queue.push(event)
  }
}
export const analytics = new Analytics()
```

Это нормально для **сервисов без состояния UI**: HTTP-клиент, логгер, аналитика, i18n, feature-flags. Плохо — когда в синглтоне держат пользовательские данные: он не реактивен, не сериализуется при SSR и не виден в devtools. Мост между синглтоном и UI делают через `shallowRef`/`markRaw`, а не через `reactive(service)`.

## SSR-подводные камни

| Подход | Изоляция на запрос | Комментарий |
|---|---|---|
| `ref` в компоненте | ✅ | создаётся заново на каждый рендер |
| `provide`/`inject` | ✅ | привязан к инстансу приложения |
| Pinia | ✅ при `createPinia()` в `setup()` сервера | см. [[SSR with Pinia]] |
| Модульный синглтон | ❌ | общий на процесс: данные одного запроса утекают в другой |
| `app.config.globalProperties` | ✅ | не работает в Vapor Mode (3.6 RC) |

```ts
// ❌ модульный стор: на сервере живёт между запросами
export const state = reactive({ user: null })

// ✅ фабрика: новый инстанс на каждый вызов
export function createState() {
  return reactive({ user: null })
}
```

Подробнее о разделяемом состоянии в модулях — [[Shared State with Composables]].

## Таблица сравнения

| Критерий | `ref` в компоненте | `provide`/`inject` | Pinia | Синглтон-сервис |
|---|---|---|---|---|
| Область видимости | компонент | поддерево | всё приложение | весь модуль/процесс |
| Реактивность | ✅ | ✅ если передан ref | ✅ | ❌ (нужен мост) |
| Devtools / time-travel | ❌ | ❌ | ✅ | ❌ |
| SSR-изоляция | ✅ | ✅ | ✅ | ❌ |
| Сериализация состояния | вручную | вручную | `pinia.state.value` | вручную |
| Плагины (persist, undo) | ❌ | ❌ | ✅ | ❌ |
| Тестируемость | тривиальная | нужен провайдер в тесте | `createTestingPinia` | подмена модуля |
| Стоимость связности | нулевая | низкая | средняя | высокая |

## Частые ошибки

- **`inject` вне `setup()`** — вернёт `undefined`, потому что нет текущего инстанса. В composable инжект вызывают синхронно в теле, а не внутри `await`.
- **Дефолт-объект в `inject`** без фабрики — общий мутируемый объект у всех потребителей.
- **`provide` «на всякий случай»** на уровне `App.vue` — это уже глобальный стор без devtools. Если провайдер один на всё приложение, берите Pinia.
- **Мутация инжектированного `ref` из потомка** — нарушает правило единственного владельца; отдавайте `readonly` + функции-действия.

## Связанное

- [[Provide & Inject]]
- [[Dependency Injection (Provide, Inject Pattern)]]
- [[Shared State with Composables]]
- [[Pinia]]
- [[State Management Patterns]]
