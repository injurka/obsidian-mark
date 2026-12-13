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

# Deep Traversal (Глубокое отслеживание)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **`traverse(value, seen)` рекурсивно читает все ключи:** `for...in` по plain object, индексы массива, `forEach` у `Set`/`Map`, `.value` у рефов.
- **Каждое чтение проходит через `get`-трап и вызывает `track`,** поэтому вотчер подписывается на все вложенные свойства — O(N).
- **`seen: Set`** защищает от циклов (A → B → A), `ReactiveFlags.SKIP` — от объектов, помеченных `markRaw`.
- **`{ deep: true }` на 10 000 объектов** — подписка на все поля и спайк CPU на старте компонента.
- **Реактивный объект, переданный в `watch` напрямую, включает deep неявно** (ссылка на Proxy не меняется); геттер `() => obj` — нет.

## 2. Визуализация (Mermaid)

```mermaid
flowchart TD
    Start["watch(obj, { deep: true })"] --> T["traverse(obj)"]
    
    T --> Obj{Это объект?}
    Obj -->|Нет| End[Возврат]
    Obj -->|Да| Loop[Цикл for...in]
    
    Loop --> Get[Чтение obj.key]
    Get --> Proxy[Proxy 'get' Trap]
    Proxy --> Track["track(obj, key) - подписка"]
    
    Track --> Recursive["traverse(obj[key])"]
    Recursive -.-> Obj
```

## 3. Ссылки на исходный код
- `packages/runtime-core/src/apiWatch.ts` (Функция `traverse`)
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Код функции `traverse` — это классический рекурсивный обход графа. Важнейшая деталь — передача `Set<any>` (визитора) для предотвращения зацикливания при циклических ссылках в объектах.

```typescript
// Упрощенная реализация из packages/runtime-core/src/apiWatch.ts

export function traverse(value: unknown, seen?: Set<unknown>) {
  // 1. Игнорируем примитивы и замороженные/нереактивные объекты
  if (!isObject(value) || (value as any)[ReactiveFlags.SKIP]) {
    return value
  }
  
  // 2. Защита от циклических ссылок (A -> B -> A)
  seen = seen || new Set()
  if (seen.has(value)) {
    return value
  }
  seen.add(value)

  // 3. Обход в зависимости от типа
  if (isRef(value)) {
    traverse(value.value, seen) // Разворачиваем рефы
  } else if (isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      traverse(value[i], seen) // Читаем индекс - трекаем
    }
  } else if (isSet(value) || isMap(value)) {
    value.forEach((v: any) => {
      traverse(v, seen) // Читаем элементы коллекций
    })
  } else if (isPlainObject(value)) {
    for (const key in value) {
      traverse((value as any)[key], seen) // Читаем ключи - трекаем
    }
  }
  return value
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Trade-offs производительности:** Вызов `{ deep: true }` на массиве из 10 000 объектов подпишет эффект на все 10 000 элементов и их поля. При старте компонента это вызовет спайк CPU (задержку основного потока). **Рекомендация инженеров Vue:** всегда избегайте `{ deep: true }`, если можно наблюдать за специфичным полем (например, `watch(() => state.hugeArray[0].foo)`).
- **Неявный Deep:** Если вы передаете в `watch` реактивный объект напрямую (`watch(reactiveObj, ...)`), Vue **автоматически** включает `deep: true` под капотом, потому что иначе такое наблюдение не имело бы смысла (ссылка на сам Proxy-объект никогда не меняется). Но если вы передаете getter-функцию (`watch(() => reactiveObj, ...)`), глубокого обхода не происходит.
