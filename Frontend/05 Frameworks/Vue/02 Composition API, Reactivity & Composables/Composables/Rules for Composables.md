---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/composables
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Rules for Composables

Правила, без которых композабл превращается в источник утечек, «магических» багов и падений на SSR: где его можно вызывать, как принимать возможно-реактивные аргументы, кто освобождает эффекты и как не сломать гидрацию.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). `toValue()` и `MaybeRefOrGetter` — с 3.3, `onScopeDispose(fn, failSilently)` и `useId()` — с 3.5.

## Именование

- Префикс `use` + camelCase: `useMouse`, `useElementSize`, `useIntersectionObserver`. Имя отвечает на вопрос «что даёт», а не «что делает».
- Префикс `use` — обещание, что функция использует Composition API. Для чистой функции (`formatPrice`, `debounce`) он вреден: читатель ждёт `setup()`-контекст.
- Фабрика, которая создаёт независимый инстанс, называется `createX()`: `createCartStore()`, `createInjectionState()` — так видно, что владение состоянием передаётся вызывающему.
- Одно публичное действие — глагол: `refresh`, `reset`, `execute`. Флаг — `isLoading`, `hasError`, а не `loadingFlag`.

## Где можно вызывать

Документация разрешает два места: `<script setup>` и `setup()`, причём **синхронно**. Дополнительно можно внутри хуков жизненного цикла (`onMounted`, `onUnmounted`) — там активный инстанс ещё доступен.

Причина запрета: композаблу нужен текущий экземпляр компонента, чтобы (1) зарегистрировать хуки жизненного цикла и (2) привязать вотчеры к владельцу, иначе они не будут остановлены при размонтировании.

```ts
// ❌ после await в обычной функции setup() контекст уже потерян
async function setup() {
  const data = await load()
  useTracker() // хуки не зарегистрируются, вотчеры утекут
}

// ❌ в обработчике события активного инстанса нет
function onClick() {
  const { x } = useMouse() // предупреждение в консоли
}

// ❌ внутри условия порядок хуков «плавает» между рендерами
if (props.enabled) {
  useTracker()
}

// ✅ верхний уровень setup() или другого композабла
const { x, y } = useMouse()

// ✅ хук жизненного цикла
onMounted(() => {
  useResizeObserver(el)
})
```

Исключение из правила «только синхронно»: в `<script setup>` композаблы можно вызывать **после** `await` — компилятор восстанавливает контекст инстанса сам (см. [[Top-level await]]).

Схема: дерево решений «можно ли вызвать композабл в этом месте».

```mermaid
flowchart TD
    A["Вызов useX()"] --> B{"Есть активный инстанс<br/>или scope"}
    B -- "нет" --> C["Предупреждение:<br/>эффекты не привязаны"]
    B -- "да" --> D{"Вызов синхронный<br/>и на верхнем уровне"}
    D -- "нет" --> E["Хуки регистрируются<br/>непредсказуемо"]
    D -- "да" --> F["Корректный вызов"]
    C --> G["Перенести в setup<br/>или script setup"]
    E --> G
```

## Аргументы: `MaybeRefOrGetter` + `toValue`

Если композабл публичный, его аргументы должны принимать значение, `ref` или геттер. Оба типа экспортируются из `vue`: `MaybeRef<T> = T | Ref<T>` — когда нужен только ref, `MaybeRefOrGetter<T> = T | Ref<T> | (() => T)` — когда допустим и геттер.

```ts
// composables/useDocumentTitle.ts
import { toValue, watchEffect, type MaybeRefOrGetter } from 'vue'

export function useDocumentTitle(title: MaybeRefOrGetter<string>) {
  watchEffect(() => {
    document.title = toValue(title) // нормализация ВНУТРИ эффекта
  })
}
```

```ts
useDocumentTitle('Статика')                 // значение
useDocumentTitle(pageTitle)                 // ref
useDocumentTitle(() => `Пост ${post.id}`)   // getter
```

Два правила, которые чаще всего нарушают:

1. `toValue()` вызывается **внутри** реактивного эффекта (`watchEffect`, геттер `watch`, `computed`). Снаружи зависимости не будут отслежены, и композабл сработает один раз.
2. Входные ref-ы и props не мутируют. Нужно изменить — сделать локальную копию: `const local = ref(toValue(source))`.

## Возврат

- Plain-объект с ref-ами, а не `reactive()`: деструктуринг должен сохранять реактивность.
- Наружу отдаётся то, что потребителю действительно нужно; внутренние детали (таймеры, контроллеры, промежуточные ref-ы) остаются в замыкании.
- Состояние, которое потребитель не должен менять, оборачивается в `readonly(value)`.
- Функция возвращается, если потребителю нужен доступ к действию, а не к состоянию.

## Очистка эффектов

`onScopeDispose` предпочтительнее `onUnmounted`: он работает и в компоненте (там `setup()` — это scope), и в standalone-композабле, созданном через `effectScope()`.

```ts
// composables/useEventListener.ts
import { onMounted, onScopeDispose } from 'vue'

export function useEventListener<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
) {
  const listener = handler as EventListener
  onMounted(() => window.addEventListener(type, listener))
  onScopeDispose(() => window.removeEventListener(type, listener))
}
```

Что обязательно освобождать: DOM-слушатели, `setInterval`/`setTimeout`, `AbortController`, подписки на внешние сторы, `IntersectionObserver`/`ResizeObserver`, сокеты. Если композабл может вызываться вне scope (например, из плагина), передайте `onScopeDispose(fn, true)` — второй аргумент подавляет предупреждение.

## SSR-совместимость

| Правило | Почему |
|---|---|
| `window`/`document` только в `onMounted` | на сервере этих глобальных объектов нет |
| Нет `localStorage` и `matchMedia` на этапе `setup` | серверный и клиентский первый рендер разойдутся, hydration mismatch |
| Нет состояния на уровне модуля с данными пользователя | модуль один на процесс, запросы увидят чужие данные |
| `useId()` вместо случайных id | id должны совпадать на сервере и клиенте |
| Тяжёлые вычисления — лениво | блокируют SSR-рендер всех запросов |

```ts
// ❌ упадёт на SSR и даст mismatch на клиенте
const width = ref(window.innerWidth)

// ✅ значение появляется после монтирования
const width = ref(0)
onMounted(() => {
  width.value = window.innerWidth
})
```

## Тестируемость

- Зависимости — аргументами: `fetcher = fetch`, `now = Date.now`, `storage`. Иначе тест требует глобального мока.
- Нет скрытых синглтонов: каждый вызов даёт чистый инстанс, тесты не протекают друг в друга.
- Очистка проверяется через `scope.stop()` (см. [[Testing Composables]]).
- Никакой логики в момент импорта модуля: побочный эффект на import выполнится до `app.mount()`.

## Частые ошибки

| ❌ Ошибка | ✅ Как правильно |
|---|---|
| `const { x } = reactive(useMouse())` | `const { x } = useMouse()`, при необходимости `const mouse = reactive(useMouse())` |
| взять только `data` и потерять `refresh` | возвращать действия в объекте и брать их при деструктуринге |
| вызов композабла в `onClick` или `v-for` | вызов в `setup()`, данные передать аргументами |
| `watch(toValue(url), ...)` | `watch(url, ...)` или `toValue()` внутри `watchEffect` |
| забытый `removeEventListener` | `onScopeDispose(() => removeEventListener(...))` |
| случайный id `Math.random()` в шаблоне | `useId()` (3.5+) |
| мутация props внутри композабла | локальный `ref` с начальным значением из props |
| `use` на чистой функции | обычное имя: `formatPrice`, `parseQuery` |

## Чек-лист перед публикацией композабла

- [ ] Имя начинается с `use`, описывает ресурс, а не действие.
- [ ] Аргументы принимают `MaybeRefOrGetter`, читаются через `toValue()` внутри эффекта.
- [ ] Возвращается объект с ref-ами и действиями, лишнее скрыто.
- [ ] Все эффекты и слушатели освобождаются в `onScopeDispose`.
- [ ] Нет обращений к DOM на этапе `setup()`.
- [ ] Нет module-scope состояния с пользовательскими данными.
- [ ] Есть тест через `effectScope`, проверяющий cleanup.

## Связанное

- [[Composables (Vue Core)]] — что такое композабл и как он устроен.
- [[Stateful vs Stateless Composables]] — владение состоянием и фабрики.
- [[Effect Scope & onScopeDispose]] — механика scope и очистки.
- [[toRef, toRefs, toValue & unref]] — нормализация аргументов.
- [[Testing Composables]] — как проверить правила в тестах.
