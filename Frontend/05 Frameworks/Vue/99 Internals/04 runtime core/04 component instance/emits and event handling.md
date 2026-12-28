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

# Emits & Event Handling

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · componentEmits.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentEmits.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **Компонентное событие — это пропс с префиксом `on`.** `emit(event, ...args)` ищет в `instance.vnode.props` ключ `toHandlerKey(camelize(event))` (и hyphenate-вариант), а для `update:modelValue` — `onUpdate:modelValue`.
- **EventEmitter'а нет:** только вызов функции или массива функций из props — отсюда нулевой оверхед по сравнению с `$on`/`$off` в Vue 2.
- **`.once` компилируется в `onClickOnce`**; факт вызова помечается в `instance.emitted`, повторный вызов блокируется.
- **`emitsOptions` нормализуются один раз** в `appContext.emitsCache` (`WeakMap`); необъявленное событие даёт dev-warning, но вызов не прерывается.
- **`v-model` на компоненте** разворачивается в пару `modelValue` + `onUpdate:modelValue` — `emit` замыкает круг обновления на родителя.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant Compiler
    participant Parent
    participant Child

    Compiler->>Parent: Компиляция: <Child @my-event="fn" /> <br/> -> h(Child, { onMyEvent: fn })

    Note over Parent, Child: Mount Phase
    Parent->>Child: Передача props: { onMyEvent: fn }

    Note over Child: Runtime Phase
    Child->>Child: emit('my-event', 42)
    Child->>Child: Форматирование: 'my-event' -> 'onMyEvent'
    Child->>Child: Поиск props['onMyEvent']
    Child->>Parent: Вызов fn(42) (callWithErrorHandling)
```

## Ссылки на исходный код (Source Code References)
- **Функция Emit:** [`packages/runtime-core/src/componentEmits.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentEmits.ts) (функция `emit`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Внутри `setupContext` и PublicInstance (для `$emit`) метод ссылается на внутреннюю функцию `emit`.

```typescript
// packages/runtime-core/src/componentEmits.ts

export function emit(
  instance: ComponentInternalInstance,
  event: string,
  ...rawArgs: any[]
) {
  if (instance.isUnmounted) return
  const props = instance.vnode.props || EMPTY_OBJ

  // 1. Нормализация имени события
  // Например: 'my-event' -> 'onMyEvent'
  // 'update:modelValue' -> 'onUpdate:modelValue'
  let handlerName = toHandlerKey(camelize(event))
  let handler = props[handlerName]

  // Если не нашли camelCase, пробуем kebab-case fallback (onMy-event)
  if (!handler && event.includes('-')) {
    handlerName = toHandlerKey(event)
    handler = props[handlerName]
  }

  // 2. Валидация аргументов в DEV режиме
  if (__DEV__) {
    const options = instance.emitsOptions
    if (options) {
      const validator = options[event]
      if (isFunction(validator)) {
        const isValid = validator(...rawArgs)
        if (!isValid) {
          warn(`Invalid event arguments: event validation failed for event "${event}".`)
        }
      }
    }
  }

  // 3. Вызов обработчика
  if (handler) {
    // callWithAsyncErrorHandling оборачивает вызов для перехвата исключений
    // и направляет их в onErrorCaptured / глобальный ErrorHandler
    callWithAsyncErrorHandling(
      handler,
      instance,
      ErrorCodes.COMPONENT_EVENT_HANDLER,
      rawArgs
    )
  }

  // 4. Одноразовые обработчики (Modifiers like .once)
  const onceHandler = props[handlerName + `Once`]
  if (onceHandler) {
    if (!instance.emitted) {
      instance.emitted = {}
    } else if (instance.emitted[handlerName]) {
      return // Уже было вызвано
    }
    instance.emitted[handlerName] = true
    callWithAsyncErrorHandling(
      onceHandler,
      instance,
      ErrorCodes.COMPONENT_EVENT_HANDLER,
      rawArgs
    )
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Zero Overhead Events:** Так как `$emit` — это просто поиск ключа в объекте и вызов функции (`props['onEvent']()`), компонентные события в Vue 3 работают с нулевым оверхедом. Нет сложной системы подписок (Event Emitter/Bus) внутри инстанса (как это было в Vue 2, где использовались `$on` и `$off`).
- **Синтаксис `.once`:** Модификатор `@click.once` компилируется в пропс `onClickOnce`. Внутри `emit` есть специальная ветка логики для поиска суффикса `Once`. Чтобы отследить, что событие уже было вызвано, инстанс использует объект `instance.emitted` как кэш.
- **`v-model` Under the Hood:** Двустороннее связывание `v-model="text"` на компоненте компилируется в передачу пропса `modelValue` и слушателя `@update:modelValue="text = $event"`. При вызове `emit('update:modelValue', 'new string')`, вызывается именно этот авто-сгенерированный обработчик, замыкающий круг обновления.
