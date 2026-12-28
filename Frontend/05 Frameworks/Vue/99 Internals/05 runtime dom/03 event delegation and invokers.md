---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime-dom
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# 03. Делегирование событий и Инвокеры (Event Delegation & Invokers)

> Версия исходников · [Vue 3.5.47 · events.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/events.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Здесь — устройство `runtime-dom` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Без делегирования:** слушатель вешается на сам элемент; экономия достигается не на количестве слушателей, а на отказе от `addEventListener`/`removeEventListener` при каждом обновлении.
- **Хранилище:** кэш инвокеров на ноде — `el._vei`, ключ — сырое имя (`onClick`); значение — замыкание `Invoker` с полями `value` (текущий хэндлер) и `attached` (время прикрепления).
- **Патчинг:** если инвокер уже есть, меняется только `invoker.value`; добавление и удаление слушателя происходят лишь при переходе `null ↔ значение`.
- **`attached` + `e.timeStamp`:** инвокер игнорирует события, инициированные до его прикрепления, — защита от «догоняющего» всплытия в дереве, перестроенном в том же тике.
- **Вызов:** `callWithAsyncErrorHandling` + `patchStopImmediatePropagation`, поддерживаются массивы хэндлеров.

## Визуализация (Mermaid)
```mermaid
sequenceDiagram
    participant C as Component Render
    participant DOM as HTMLElement
    participant VEI as VEI (Invoker)
    participant H1 as Handler 1 (old)
    participant H2 as Handler 2 (new)

    Note over C,DOM: Первичное монтирование
    C->>DOM: addEventListener('click', invoker)
    DOM->>VEI: Создается invoker.value = Handler 1

    Note over C,DOM: Обновление компонента (функция изменилась)
    C->>VEI: Мутация: invoker.value = Handler 2
    Note over C,DOM: ВАЖНО: removeEventListener не вызывается!

    Note over DOM,H2: Происходит клик пользователя
    DOM->>VEI: Браузер вызывает invoker()
    VEI->>H2: invoker вызывает актуальный invoker.value()
```

## Ссылки на исходный код
- Патчинг событий и логика VEI: [`packages/runtime-dom/src/modules/events.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/events.ts)

## Разбор реализации (Code Deep Dive)

В `runtime-dom` каждый элемент получает секретное свойство `_vei` (Vue Event Invokers). Это кэш всех созданных оберток для конкретной ноды.

```typescript
// packages/runtime-dom/src/modules/events.ts

export function patchEvent(
  el: Element & { _vei?: Record<string, Invoker | undefined> },
  rawName: string,
  prevValue: EventValue | null,
  nextValue: EventValue | null,
  instance: ComponentInternalInstance | null = null
) {
  // Кэш инвокеров на DOM-ноде
  const invokers = el._vei || (el._vei = {})
  const existingInvoker = invokers[rawName]

  if (nextValue && existingInvoker) {
    // ПАТЧИНГ: Быстрый путь (Fast Path)
    // Функция-обработчик изменилась, но инвокер уже висит.
    // Просто подменяем ссылку на новую функцию, не трогая DOM.
    existingInvoker.value = nextValue
  } else {
    // Парсим имя: 'onClick' -> 'click' (обработка capture/once модификаторов скрыта)
    const [name, options] = parseName(rawName)

    if (nextValue) {
      // ДОБАВЛЕНИЕ: Создаем новый инвокер
      const invoker = (invokers[rawName] = createInvoker(nextValue, instance))
      el.addEventListener(name, invoker, options)
    } else if (existingInvoker) {
      // УДАЛЕНИЕ: Очищаем, если nextValue = null (слушатель убрали)
      el.removeEventListener(name, existingInvoker, options)
      invokers[rawName] = undefined
    }
  }
}

// Создание функции-замыкания (Invoker)
function createInvoker(initialValue: EventValue, instance: ComponentInternalInstance | null) {
  const invoker: Invoker = (e: Event & { _vts?: number }) => {
    // ... проверка времени срабатывания (микротаск-хак, см. ниже)
    if (e.timeStamp >= invoker.attached - 1) {
      // Вызов актуальной функции. Поддержка массивов обработчиков.
      callWithAsyncErrorHandling(
        patchStopImmediatePropagation(e, invoker.value),
        instance,
        ErrorCodes.NATIVE_EVENT_HANDLER,
        [e]
      )
    }
  }
  // Храним актуальный хэндлер в свойстве
  invoker.value = initialValue
  // Храним время прикрепления
  invoker.attached = getNow()
  return invoker
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Экономия вызовов движка браузера:**
   Паттерн Invoker кардинально снижает нагрузку на C++ биндинги браузера (где происходят переходы из JS-контекста в нативный контекст браузера). Мутация `invoker.value = newHandler` — это просто присвоение ссылки в JavaScript памяти, что выполняется практически за `0 мс`.

2. **Проблема Timestamp (The Microtask Bubbling Issue):**
   Это знаменитый edge-case, решенный во Vue 3. Представьте: клик по элементу "A" вызывает обновление реактивного стейта, который синхронно (или в микротаске) рендерит элемент "B" (выше по дереву DOM) и вешает на него обработчик клика.
   Поскольку нативное событие клика всё ещё находится в фазе "Всплытия" (bubbling), оно долетит до свежесозданного элемента "B" и вызовет его обработчик в рамках *одного и того же* физического клика пользователя.
   **Решение:** В `createInvoker` Vue сохраняет время прикрепления обработчика (`invoker.attached`). При срабатывании инвокера он сравнивает время события (`e.timeStamp`) с временем прикрепления. Если событие произошло *раньше*, чем был прикреплен обработчик, инвокер игнорирует его.

3. **Поддержка массивов обработчиков:**
   Vue поддерживает синтаксис `@click="[handler1, handler2]"`. Значение `invoker.value` может быть массивом. Функция `callWithAsyncErrorHandling` умеет разворачивать этот массив и вызывать функции по очереди, оборачивая всё в `try/catch`, чтобы ошибка в одном хэндлере не убила всё приложение (ошибки отправляются в `app.config.errorHandler`).

## Связанное

- [[Rendering Mechanism]] — канон темы
