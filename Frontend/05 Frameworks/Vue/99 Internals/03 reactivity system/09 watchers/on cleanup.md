---
type: internal
tags:
  - vue/internals
  - vue/internals/reactivity
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Watch Cleanup (Очистка сайд-эффектов)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`doWatch` держит `let cleanup` в замыкании;** `onCleanup(fn)` записывает `cleanup = effect.onStop = ...` и обнуляет его после вызова.
- **`job()` вызывает сохранённый `cleanup()` до `effect.run()`** и нового `cb(newValue, oldValue, onCleanup)` — так отменяется предыдущий запрос.
- **`effect.onStop`** покрывает и финальную остановку вотчера (размонтирование), не только повторный запуск.
- **Vue 3.5+:** `onWatcherCleanup(fn)` регистрирует колбэк через глобальный стейт (аналог `activeEffect`), без прокидывания аргумента.
- **Ошибка в cleanup** идёт в `callWithErrorHandling` (`WATCH_CLEANUP`) и не роняет планировщик.
- **Без cleanup** `window.addEventListener` в вотчере накапливает слушателей на каждом триггере.

## 2. Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant User
    participant Watcher
    participant Hook as onCleanup Hook
    participant API as Fetch Request

    User->>Watcher: id = 1
    Watcher->>Hook: register(abortController.abort)
    Watcher->>API: fetch(/api/1)
    
    User->>Watcher: id = 2 (через 50мс)
    Watcher->>Hook: Исполняет старый хук
    Hook->>API: abort() - отмена fetch(/api/1)
    
    Watcher->>Hook: register(newAbortController.abort)
    Watcher->>API: fetch(/api/2)
    
    API-->>Watcher: return /api/2
    Note over Watcher: UI получает актуальные данные
```

## 3. Ссылки на исходный код
- `packages/runtime-core/src/apiWatch.ts` (Тип `WatchOnCleanup` и функция вызова)
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

В реализации `apiWatch` под каждый вотчер аллоцируется переменная для хранения хука очистки (`cleanup`).

```typescript
// Упрощенная логика из packages/runtime-core/src/apiWatch.ts

function doWatch(source, cb) {
  let cleanup: (() => void) | undefined

  // Эта функция передается третьим аргументом в пользовательский коллбэк
  const onCleanup = (fn: () => void) => {
    // Привязываем функцию очистки к текущему эффекту
    cleanup = effect.onStop = () => {
      callWithErrorHandling(fn, instance, ErrorCodes.WATCH_CLEANUP)
      cleanup = undefined
    }
  }

  const job = () => {
    if (cleanup) {
      // ПЕРЕД выполнением нового коллбэка, запускаем старый cleanup
      cleanup()
    }
    const newValue = effect.run()
    // Выполняем вотчер
    cb(newValue, oldValue, onCleanup)
  }
}
```

*Vue 3.5+ Note:* Добавлен `onWatcherCleanup(() => {})`, который использует глобальный стейт (подобно `inject` или `activeEffect`), чтобы зарегистрировать очистку без необходимости прокидывать аргумент `onCleanup` через параметры коллбэка.

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Где выполняется Cleanup?** Он выполняется в том же тике, в котором начинает работать новый триггер вотчера. Ошибка внутри `onCleanup` перехватывается глобальным обработчиком `app.config.errorHandler`, чтобы не уронить весь планировщик (Scheduler).
- **Использование с AbortController:** Идеальный паттерн использования `onCleanup` — это вызов `controller.abort()` для отмены HTTP-запросов (fetch / axios).
- **Утечки памяти:** Если внутри вотчера подписываться на глобальные события (`window.addEventListener`), и не отписываться в `onCleanup`, каждый триггер вотчера будет добавлять нового слушателя, что приведет к катастрофической утечке памяти.
