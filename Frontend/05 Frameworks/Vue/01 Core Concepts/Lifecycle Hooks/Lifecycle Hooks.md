---
type: hub
tags:
  - vue/core
  - vue/core/lifecycle
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lifecycle Hooks

Жизненный цикл — фиксированная последовательность стадий инстанса: создание → монтирование → обновления → размонтирование. Хуки позволяют вклиниться в каждую стадию, а выбор API (Composition или Options) меняет только форму записи, не порядок вызовов.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). Vue 2 не поддерживается (EOL 31.12.2023).

## Схема

```text
setup()                    ← Composition API: весь «до-монтирования» код
  │
beforeCreate → created     ← Options API; на сервере тоже выполняются
  │
beforeMount                ← DOM ещё не создан
  │
mounted                    ← DOM вставлен; браузерные API — здесь
  │
beforeUpdate → updated     ← на каждое изменение реактивных данных
  │
beforeUnmount → unmounted  ← очистка таймеров, слушателей, подписок
```

![[lifecycle.png]]

Порядок для пары «родитель — ребёнок»:

| Стадия | Последовательность |
|---|---|
| mount | parent `beforeMount` → child `beforeMount` → child `mounted` → parent `mounted` |
| update | parent `beforeUpdate` → child `beforeUpdate` → child `updated` → parent `updated` |
| unmount | parent `beforeUnmount` → child `beforeUnmount` → child `unmounted` → parent `unmounted` |

Схема: хуки сгруппированы по фазам — от создания инстанса до размонтирования и кэша `KeepAlive`.

```mermaid
mindmap
  root((Lifecycle Hooks))
    Создание
      setup["setup()"]
      beforeCreate
      created
    Монтирование
      beforeMount
      mounted
    Обновление
      beforeUpdate
      updated
    Размонтирование
      beforeUnmount
      unmounted
    KeepAlive
      activated
      deactivated
    Ошибки и SSR
      onErrorCaptured
      onServerPrefetch
```

## 🧩 Заметки раздела

- [[Composition API Hooks]] — `onMounted`, `onUpdated`, `onUnmounted`, `onActivated`, `onErrorCaptured`; правило «регистрировать синхронно в `setup()`»; таблица соответствия Options API.
- [[Options API Hooks]] — полный список хуков `beforeCreate`→`unmounted`, `errorCaptured`, `serverPrefetch`, `renderTracked`/`renderTriggered`, порядок вызовов и переименования Vue 2 → Vue 3.
- [[Server-Side Lifecycle (SSR)]] — какие хуки не вызываются на сервере, `onServerPrefetch`, SSR-безопасный код, гидрация и `useId`.

## 🛠 Что делать в каком хуке

| Задача | Куда писать |
|---|---|
| Инициализация реактивного state | тело `setup()` |
| Чтение DOM, замеры, графики | `onMounted` |
| Подписки, таймеры, сокеты (создание) | `onMounted` |
| Снятие подписок и таймеров | `onBeforeUnmount` |
| Реакция на конкретное изменение данных | `watch` + `nextTick` |
| Реакция на любое обновление DOM | `onUpdated`, без мутаций state |
| Пауза работы при уходе в кэш | `onDeactivated` / `onActivated` |
| Данные до серверного рендера | `onServerPrefetch` |
| Перехват ошибок потомков | `onErrorCaptured` |

## ⚠️ Что важно помнить

- Хуки Composition API вызываются **только синхронно** во время `setup()`: `setTimeout(() => onMounted(...))` не сработает.
- `setup()` выполняется **раньше** `beforeCreate` — в `<script setup>` эти хуки не нужны.
- `onUnmounted` не вызывается на сервере: таймеры и слушатели на сервере не чистятся никогда.
- Мутация состояния в `updated` → бесконечный цикл обновлений; для точечной реакции есть `nextTick()`.
- `deactivated` не останавливает эффекты: `watch` и интервалы кэшированного компонента продолжают работать.

## Связанное

- [[Reactivity vs Virtual DOM Lifecycle]] — как реактивность запускает обновления и где в этом месте хуки.
- [[Components (Vue)]] — контракт компонента, внутри которого живёт жизненный цикл.
- [[KeepAlive]] — `activated`/`deactivated` и кэширование инстансов.
- [[Server-Side Rendering (SSR)]] — общий контекст серверного рендера.
- [[Error Handling (onErrorCaptured & app.config)]] — `errorCaptured` и границы ошибок.
