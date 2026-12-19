---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-13
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# 02 Runtime Vapor: Event Delegation

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vapor Mode (No Virtual DOM)]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Компилятор превращает `v-on:click` в `delegate(node, 'click', handler)`**, а не в `addEventListener` на узле.
- **Рантайм держит один глобальный слушатель** на тип события (корень документа/контейнера); хендлеры лежат в словаре, привязанном к самому DOM-узлу.
- **Диспетчеризация:** глобальный обработчик ловит событие на bubbling, идёт от `event.target` вверх по дереву и вызывает сохранённые хендлеры.
- **Экономия:** вместо N слушателей — 1, монтирование списка не платит `addEventListener` за каждый узел.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant User
    participant GlobalRoot as Document/Container (Global Listener)
    participant DOMNode as <button> (Clicked Target)
    participant VaporDict as Vapor Node Dictionary `$$ve`
    participant Handler as User function

    User->>DOMNode: Click!
    DOMNode-->>GlobalRoot: Event Bubbles up
    GlobalRoot->>GlobalRoot: Intercept 'click'
    
    GlobalRoot->>DOMNode: Traverse up from target
    DOMNode->>VaporDict: Look for `$$ve.click`
    VaporDict-->>GlobalRoot: Return handler function
    GlobalRoot->>Handler: Execute user handler
```

## Списки исходного кода (Source Code References)

- `packages/runtime-vapor/src/dom/event.ts` — Делегирование и диспетчеризация событий.

## Разбор реализации (Code Deep Dive)

На уровне компилятора, `v-on:click="doSomething"` генерирует вызов функции `delegate`:

```typescript
import { delegate } from 'vue/vapor'

// В скомпилированном коде
delegate(n1, 'click', () => _ctx.doSomething())
```

В рантайме функция `delegate` не вызывает `addEventListener` для `n1`:

```typescript
// packages/runtime-vapor/src/dom/event.ts (упрощенно)

// Глобальный набор уже навешанных типов событий
const delegatedEvents = new Set<string>()

export function delegate(node: Element, event: string, handler: Function) {
  // 1. Сохраняем обработчик прямо на объекте DOM-узла (hack)
  const handlers = (node as any).$$ve || ((node as any).$$ve = {})
  handlers[event] = handler

  // 2. Если слушатель на документ еще не добавлен - добавляем
  if (!delegatedEvents.has(event)) {
    delegatedEvents.add(event)
    document.addEventListener(event, dispatchDelegatedEvent)
  }
}

// Глобальный диспетчер
function dispatchDelegatedEvent(e: Event) {
  let target = e.target as Element | null
  const type = e.type
  
  // Симуляция всплытия (поднимаемся вверх)
  while (target) {
    const handlers = (target as any).$$ve
    if (handlers && handlers[type]) {
      // Вызов обработчика
      handlers[type](e)
    }
    // Если propagation остановлен - выходим
    if ((e as any)._vaporStop) break
    target = target.parentElement
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Не всплывающие события (Non-bubbling):** Некоторые события в браузере не всплывают (например, `scroll`, `focus`, `blur`, `load`). Vapor знает об этом (держит словарь спецификации) и для таких событий fallback'ится на стандартный `addEventListener` прямо на узел. Делегирование работает только для пузырьковых (bubbling) событий (`click`, `input`, `keydown` и т.д.).
2. **Символ `$$ve`:** Сохранение данных напрямую в DOM-узел (`node.$$ve`) — это классический грязный хак, который позволяет избежать использования `WeakMap` (что работало бы медленнее). JS-движки отлично оптимизируют добавление кастомных свойств к объектам (даже DOM-узлам), если они добавляются консистентно.
3. **`stopPropagation`:** Поскольку нативное событие `click` на самом деле всегда доходит до документа (ведь слушатель висит там), вызов `e.stopPropagation()` внутри юзер-кода не остановит нативное всплытие (оно уже произошло). Вместо этого Vapor патчит объект события (Monkey-patching), переопределяя метод `stopPropagation`, чтобы установить флажок `e._vaporStop = true`, и цикл `while(target)` в диспетчере прекращает работу.

## Связанное

- [[Vapor Mode (No Virtual DOM)]]
