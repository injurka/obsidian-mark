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

# Array Instrumentations (Инструментирование массивов)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`arrayInstrumentations` — словарь функций,** подменяющих методы массива; `get`-ловушка `baseHandlers` отдаёт их из словаря раньше, чем `Reflect.get`.
- **Поиск (`includes`, `indexOf`, `lastIndexOf`):** сначала трекаются все индексы (`track(arr, GET, i)`) до `this.length`, затем поиск по реактивным аргументам, а при `-1`/`false` — повтор по `args.map(toRaw)`.
- **Мутации (`push`, `pop`, `shift`, `unshift`, `splice`):** `pauseTracking()` → вызов на `toRaw(this)` → `resetTracking()`.
- **Зачем пауза:** `push` внутри читает `length`, и без паузы эффект подписался бы на `length`, а следующий `push` дал бы повторный вход.
- **`arr.length = 0`** идёт через обычный `set`-хендлер: ветка `key === 'length'` триггерит все удалённые индексы.

## 2. Визуализация (Mermaid)

```mermaid
flowchart TD
    App[Компонент] -->|arr.push| Proxy
    Proxy -->|instrumentation| PushHook["Instrumented push()"]
    
    PushHook --> P1["pauseTracking()"]
    P1 --> Native["Native arr.push()"]
    Native --> R["resetTracking()"]
    R --> Trig["trigger(length)"]
```

## 3. Ссылки на исходный код
- `packages/reactivity/src/arrayInstrumentations.ts`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

В Vue есть специальный объект, который перехватывает вызовы методов массивов до того, как они дойдут до нативного `Array.prototype`.

```typescript
// packages/reactivity/src/arrayInstrumentations.ts

const arrayInstrumentations: Record<string, Function> = {}

// 1. Поиск: indexOf, lastIndexOf, includes
;(['includes', 'indexOf', 'lastIndexOf'] as const).forEach(key => {
  arrayInstrumentations[key] = function (this: unknown[], ...args: unknown[]) {
    const arr = toRaw(this) // Берем сырой массив
    for (let i = 0, l = this.length; i < l; i++) {
      track(arr, TrackOpTypes.GET, i + '') // Трекаем индексы
    }
    // Сначала ищем по реактивным аргументам
    const res = (arr as any)[key](...args)
    if (res === -1 || res === false) {
      // Если не нашли - ищем по "сырым" аргументам
      return (arr as any)[key](...args.map(toRaw))
    }
    return res
  }
})

// 2. Мутации: push, pop, shift, unshift, splice
;(['push', 'pop', 'shift', 'unshift', 'splice'] as const).forEach(key => {
  arrayInstrumentations[key] = function (this: unknown[], ...args: unknown[]) {
    // ВАЖНО: Останавливаем сбор зависимостей!
    pauseTracking()
    const res = (toRaw(this) as any)[key].apply(this, args)
    resetTracking()
    return res
  }
})
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Почему `pauseTracking()` важен для `push`:** Внутри движка V8 метод `push` выполняет два действия: 1) Читает текущий `length` 2) Записывает `length + 1`. Если мы находимся внутри `effect()`, шаг 1 добавит `length` в зависимости. Это означает, что ЛЮБОЙ другой `push` вызовет триггер этого эффекта. Приостанавливая трекинг, мы говорим: "Вызов push — это явная мутация, а не чтение, нам не нужно отслеживать `length` в этом контексте".
- **Свойство `length`:** Изменение длины массива напрямую (например, `arr.length = 0`) обрабатывается в основном `set` хендлере. Там есть специальный блок: если свойство ключа это `'length'`, триггерятся все индексы, которые оказались удалены в результате усечения массива.
