---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Error Handling Boundaries

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · errorHandling.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/errorHandling.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`callWithErrorHandling(fn, instance, type, args)`** — try/catch вокруг любого пользовательского кода; `handleError(err, instance, type, throwInDev)` — единая воронка для всех ошибок.
- **`errorCaptured`-хуки собираются по цепочке `instance.parent`** снизу вверх; возврат `false` останавливает всплытие.
- **Дальше — `appContext.config.errorHandler`**, а если его нет, `logError`: в dev ошибка пробрасывается, в prod уходит в `console.error`.
- **`ErrorCodes`** (`SETUP_FUNCTION`, `RENDER_FUNCTION`, `WATCH_CALLBACK`, `LIFECYCLE_HOOK`, `APP_ERROR_HANDLER`, …) попадают в третий аргумент и в текст dev-сообщения.
- **`callWithAsyncErrorHandling`** навешивает `.catch` на возвращённый промис — rejected `async` хуки и обработчики событий не теряются.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Ошибка в Component C <br/> (напр. в setup или render)"] --> B{Есть onErrorCaptured<br/>в Component B?}
    B -->|Да| C["Вызов onErrorCaptured()"]
    C --> D{Возвращает false?}
    D -->|Да| E["Остановка всплытия <br/>(Ошибка обработана)"]
    D -->|Нет| F

    B -->|Нет| F{Есть onErrorCaptured<br/>в Component A?}
    F -->|Да| G["Вызов onErrorCaptured()"]
    G --> H{Возвращает false?}
    H -->|Да| E
    H -->|Нет| I[Global App Context]
    F -->|Нет| I

    I --> J{Установлен <br/>app.config.errorHandler?}
    J -->|Да| K["Вызов errorHandler(err, instance, info)"]
    J -->|Нет| L["console.error(err)"]
```

## Ссылки на исходный код (Source Code References)
- **Утилиты обработки ошибок:** [`packages/runtime-core/src/errorHandling.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/errorHandling.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В Vue все потенциально опасные операции (пользовательский код) оборачиваются в функцию `callWithErrorHandling` или `callWithAsyncErrorHandling`.

```typescript
// packages/runtime-core/src/errorHandling.ts

// Синхронный перехват
export function callWithErrorHandling(
  fn: Function,
  instance: ComponentInternalInstance | null,
  type: ErrorTypes, // Enum: SETUP_FUNCTION, RENDER_FUNCTION, WATCH_GETTER...
  args?: unknown[]
) {
  let res
  try {
    res = args ? fn(...args) : fn()
  } catch (err) {
    handleError(err, instance, type)
  }
  return res
}

// Асинхронный перехват (для промисов и async setup)
export function callWithAsyncErrorHandling(
  fn: Function | Function[],
  instance: ComponentInternalInstance | null,
  type: ErrorTypes,
  args?: unknown[]
): any {
  // ... (вызов fn)
  res = callWithErrorHandling(fn, instance, type, args)
  if (res && isPromise(res)) {
    res.catch(err => {
      handleError(err, instance, type)
    })
  }
  return res
}

export function handleError(
  err: unknown,
  instance: ComponentInternalInstance | null,
  type: ErrorTypes,
  throwInDev = true
) {
  const contextVNode = instance ? instance.vnode : null
  if (instance) {
    let cur = instance.parent
    // Всплытие по цепочке родителей
    while (cur) {
      const errorCapturedHooks = cur.ec // массив хуков onErrorCaptured
      if (errorCapturedHooks) {
        for (let i = 0; i < errorCapturedHooks.length; i++) {
          // Если хотя бы один хук вернет false, останавливаем всплытие
          if (errorCapturedHooks[i](err, instance, type) === false) {
            return
          }
        }
      }
      cur = cur.parent
    }
  }

  // Достигли глобального уровня
  const appErrorHandler = instance && instance.appContext.config.errorHandler
  if (appErrorHandler) {
    callWithErrorHandling(
      appErrorHandler,
      null,
      ErrorCodes.APP_ERROR_HANDLER,
      [err, instance?.proxy, type]
    )
    return
  }

  // Дефолтный fallback
  logError(err, type, contextVNode, throwInDev)
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Безопасность самого ErrorHandler:** Что если ошибка произойдет внутри глобального `errorHandler`? Vue предвидит это: вызов `appErrorHandler` обернут в `callWithErrorHandling` с типом `APP_ERROR_HANDLER`. Если ошибка случится и там, она перехватится и уже не будет передана в глобальный хендлер (чтобы избежать бесконечного цикла), а просто выведется в консоль.
- **Интеграция с Async setup:** Vue автоматически ловит отброшенные Promise (rejected), возвращаемые из асинхронных хуков (например `onMounted(async () => {...})`).
- **Трансляция (Type Info):** Третий аргумент `type` содержит внутренний код, который преобразуется в понятную строку (например, "render function" или "v-on handler"). Это позволяет трекерам вроде Sentry или Datadog точно указывать фазу, на которой произошел краш.
