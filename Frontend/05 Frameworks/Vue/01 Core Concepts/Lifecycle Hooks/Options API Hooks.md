---
type: note
tags:
  - vue/core
  - vue/core/lifecycle
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Options API Hooks

Хуки жизненного цикла — точки, в которые Vue вызывает код компонента: создание, монтирование, обновление, размонтирование. В Options API это методы объекта-опции (`mounted`, `updated`); в Composition API — функции `onMounted`, `onUpdated`. Набор состояний один и тот же, отличается только форма записи.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). Options API поддерживается, но не рекомендуется для нового кода.

## Все хуки

| Хук | Когда вызывается | SSR | Composition API |
|---|---|---|---|
| `beforeCreate` | сразу после инициализации инстанса, до `data` | да | не нужен (`setup`) |
| `created` | после настройки `data`, `computed`, `methods`, `watch` | да | не нужен (`setup`) |
| `beforeMount` | перед первым рендером, DOM ещё не создан | нет | `onBeforeMount` |
| `mounted` | после вставки DOM в контейнер | нет | `onMounted` |
| `beforeUpdate` | перед патчем DOM | нет | `onBeforeUpdate` |
| `updated` | после патча DOM | нет | `onUpdated` |
| `beforeUnmount` | перед размонтированием, инстанс ещё рабочий | нет | `onBeforeUnmount` |
| `unmounted` | после размонтирования и остановки эффектов | нет | `onUnmounted` |
| `activated` | вставка дерева из кэша `<KeepAlive>` | нет | `onActivated` |
| `deactivated` | уход дерева в кэш `<KeepAlive>` | нет | `onDeactivated` |
| `errorCaptured` | ошибка из потомка | нет | `onErrorCaptured` |
| `renderTracked` | трекинг зависимости рендер-эффекта (dev) | нет | `onRenderTracked` |
| `renderTriggered` | срабатывание зависимости рендер-эффекта (dev) | нет | `onRenderTriggered` |
| `serverPrefetch` | перед рендером на сервере | **только SSR** | `onServerPrefetch` |

В `setup()` доступны те же стадии, кроме `beforeCreate`/`created`: код, который в Options API писался бы в них, просто пишется в теле `setup()`.

## Общая схема

![[lifecycle.png]]

## Порядок вызова: родитель и ребёнок

Схема: порядок хуков при монтировании, обновлении и размонтировании пары «родитель — ребёнок» — создание идёт сверху вниз, завершение снизу вверх.

```mermaid
sequenceDiagram
    participant P as Родитель
    participant C as Ребёнок
    Note over P: beforeCreate и created
    P->>C: создание ребёнка
    Note over C: beforeCreate и created
    Note over P: beforeMount
    P->>C: beforeMount ребёнка
    Note over C: mounted
    C-->>P: ребёнок смонтирован
    Note over P: mounted
    Note over P,C: обновление
    P->>C: beforeUpdate
    Note over C: updated
    C-->>P: updated ребёнка
    Note over P: updated
    Note over P,C: размонтирование
    P->>C: beforeUnmount
    Note over C: unmounted
    C-->>P: ребёнок размонтирован
    Note over P: unmounted
```

Правило запоминания: **создание идёт сверху вниз, а завершение — снизу вверх**. Родитель считается смонтированным только после того, как смонтировались все его синхронные дети; `mounted` ребёнка всегда раньше `mounted` родителя.

Исключения: асинхронные компоненты и компоненты внутри `<Suspense>` не считаются «синхронными детьми», поэтому родительский `mounted` может сработать раньше.

## `beforeCreate` и `created`

```ts
import { defineComponent } from 'vue'

export default defineComponent({
  data() {
    return { items: [] as string[] }
  },
  beforeCreate() {
    // props уже разрешены, но data/computed/methods ещё нет
    console.log(this.$options.name)
  },
  created() {
    // data, computed, methods и watch готовы; $el ещё нет
    this.items = ['a', 'b']
  },
})
```

`setup()` в Composition API выполняется **до** `beforeCreate`. Поэтому в компоненте со `<script setup>` эти два хука не нужны — их роль играет тело `setup()`.

## `beforeMount` и `mounted`

```ts
export default defineComponent({
  data() {
    return { width: 0 }
  },
  mounted() {
    // DOM доступен: можно мерить размеры, вешать слушатели, инициализировать графики
    const el = this.$el as HTMLElement
    this.width = el.clientWidth
  },
})
```

- `beforeMount` — состояние готово, DOM ещё нет. Практически не используется: то же самое можно сделать в `created`.
- `mounted` — DOM вставлен. Здесь живут все side effects, требующие DOM или браузерных API.
- `mounted` не гарантирует, что документ уже содержит корневой контейнер (например, при монтировании в отсоединённый узел).

## `beforeUpdate` и `updated`

```ts
export default defineComponent({
  data() {
    return { list: [] as number[], prevScroll: 0 }
  },
  beforeUpdate() {
    // DOM ещё старый: удобно сохранить scrollTop перед перерисовкой
    this.prevScroll = (this.$el as HTMLElement).scrollTop
  },
  updated() {
    // DOM уже новый, но мутировать state здесь нельзя — уйдёт в бесконечный цикл
    ;(this.$el as HTMLElement).scrollTop = this.prevScroll
  },
})
```

> [!warning] Не меняй состояние в `updated`
> Любая запись в реактивные данные внутри `updated` запускает новый цикл обновления. Если нужно отреагировать на конкретное изменение — используй `watch` + `nextTick()`.

`updated` вызывается после **любого** обновления DOM компонента, а не только «того самого». Для точечной реакции после конкретного изменения — `await nextTick()` в обработчике.

## `beforeUnmount` и `unmounted`

```ts
export default defineComponent({
  created() {
    this.onResize = () => { /* ... */ }
    window.addEventListener('resize', this.onResize)
  },
  beforeUnmount() {
    // инстанс полностью рабочий: снимаем слушатели, чистим таймеры
    window.removeEventListener('resize', this.onResize)
  },
  unmounted() {
    // инстанс уже мёртв: реактивные эффекты остановлены
  },
})
```

Утечки почти всегда рождаются здесь: `setInterval`, `addEventListener`, WebSocket, `ResizeObserver`. Всё, что создано в `mounted`/`created`, должно быть снято в `beforeUnmount`.

## `activated` и `deactivated`

Работают только внутри `<KeepAlive>`:

- `activated` — при первом монтировании и при каждом возврате из кэша;
- `deactivated` — при уходе в кэш и при финальном размонтировании;
- срабатывают и у потомков кэшированного дерева.

```ts
export default defineComponent({
  activated() { this.startPolling() },
  deactivated() { this.stopPolling() },
})
```

## `errorCaptured`

```ts
export default defineComponent({
  errorCaptured(err: unknown, instance: ComponentPublicInstance | null, info: string) {
    this.error = (err as Error).message
    reportToSentry(err, { info, component: instance?.$options.name })
    return false // остановить всплытие: app.config.errorHandler не вызовется
  },
})
```

| Аспект | Поведение |
|---|---|
| Источники ошибок | рендер, обработчики событий, хуки, `setup()`, watchers, директивы, transition-хуки |
| Порядок | снизу вверх по цепочке родителей (как всплытие DOM-событий) |
| Возврат `false` | ошибка считается обработанной, дальше не идёт |
| `app.config.errorHandler` | вызывается по умолчанию, если никто не вернул `false` |
| `info` в проде | короткий код вместо полной строки |
| Ошибка внутри самого хука | уходит в `errorHandler` вместе с исходной |

Не рендерь в состоянии ошибки тот же контент, который её вызвал: получишь бесконечный цикл. Показывай отдельный fallback-UI, см. [[Error Handling (onErrorCaptured & app.config)]].

## `serverPrefetch`

Единственный хук, работающий только на сервере: возвращает Promise, и серверный рендерер ждёт его разрешения перед рендером компонента.

```ts
export default defineComponent({
  data() {
    return { post: null as { title: string } | null }
  },
  async serverPrefetch() {
    this.post = await fetchPost(this.id)
  },
  async mounted() {
    // клиентский переход на тот же маршрут: данных нет, грузим сами
    if (!this.post) this.post = await fetchPost(this.id)
  },
})
```

## `renderTracked` и `renderTriggered` (dev)

Отладочные хуки рендер-эффекта, работают только в dev-сборке:

```ts
export default defineComponent({
  renderTracked(e) {
    console.log('track', e.key, e.type) // 'get' | 'has' | 'iterate'
  },
  renderTriggered(e) {
    console.log('trigger', e.key, e.newValue) // 'set' | 'add' | 'delete' | 'clear'
  },
})
```

`renderTriggered` — самый быстрый способ найти, какое состояние вызывает лишний ререндер. В Composition API — `onRenderTracked` / `onRenderTriggered`, подробнее в [[Debugging Reactivity]].

## Что изменилось в Vue 3

| Vue 2 | Vue 3 | Статус |
|---|---|---|
| `beforeDestroy` | `beforeUnmount` | переименован |
| `destroyed` | `unmounted` | переименован |
| `$listeners` | часть `$attrs` | удалено |
| `beforeCreate` / `created` | есть, но не нужны со `setup` | не deprecated |
| Хуки Options API в целом | работают | не deprecated, но новый код — Composition API |

Сам набор стадий не менялся: Vue 3 добавил `serverPrefetch` в Options API и compositions-аналоги всех хуков. Vue 2 не поддерживается — EOL с 31.12.2023 (2.7.16).

## Связанное

- [[Composition API Hooks]]
- [[Lifecycle Hooks]]
- [[Server-Side Lifecycle (SSR)]]
- [[KeepAlive]]
- [[Error Handling (onErrorCaptured & app.config)]]
