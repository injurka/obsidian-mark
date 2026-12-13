---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/system
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# isRef & isReactive

Предикаты, которые отвечают на вопрос «что мне пришло»: ref, реактивный прокси, readonly-прокси или обычное значение. Нужны на границах API — в композаблах, плагинах, утилитах, принимающих «что угодно реактивное».

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19. Все предикаты — стабильный публичный API.

## isRef

```ts
function isRef<T>(r: Ref<T> | unknown): r is Ref<T>
```

`true` для объектов с внутренним флагом `__v_isRef`. Это type predicate: TypeScript сузит тип в ветке `if`.

```ts
import { computed, isRef, readonly, ref } from 'vue'

isRef(ref(1))             // true
isRef(computed(() => 1))  // true — computed это ref
isRef(readonly(ref(1)))   // true
isRef({ value: 1 })       // false — обычный объект не ref
isRef(null)               // false
```

`computed` и `readonly(ref)` попадают в одну категорию намеренно: у всех есть `.value`, и все подходят туда, где ожидается `Ref<T>`. Поэтому `'value' in obj` — плохая замена: ложные срабатывания на DOM-элементах.

## unref

```ts
function unref<T>(ref: T | Ref<T>): T
```

```ts
unref(1)      // 1
unref(ref(1)) // 1

// эквивалент
const value = isRef(input) ? input.value : input
```

Геттеры не вызывает — для этого `toValue()` (см. [[toRef, toRefs, toValue & unref]]).

## isReactive

```ts
function isReactive(value: unknown): boolean
```

`true` для прокси от `reactive()` и `shallowReactive()`. Для readonly-прокси поверх reactive тоже `true`: флаг читается с исходного target.

```ts
isReactive(reactive({}))           // true
isReactive(shallowReactive({}))    // true
isReactive(readonly(reactive({}))) // true
isReactive(readonly({}))           // false
isReactive(ref({}))                // false — сам ref не прокси
isReactive(ref({}).value)          // true — значение-объект обёрнуто
```

## isProxy

```ts
function isProxy(value: any): boolean
```

Шире `isReactive`: `true` для любого прокси Vue — `reactive`, `readonly`, `shallowReactive`, `shallowReadonly`.

```ts
isProxy(readonly({}))        // true
isProxy(shallowReadonly({})) // true
isProxy(ref(1))              // false — ref не прокси
isProxy(new Proxy({}, {}))   // false — чужой прокси не считается
```

Полезен в утилитах сериализации: `JSON.stringify` от прокси работает, но чище снять обёртку `toRaw()`.

## isReadonly и isShallow

```ts
function isReadonly(value: unknown): boolean
function isShallow(value: unknown): boolean
```

`isReadonly` — для `readonly()`, `shallowReadonly()` и **computed без `set`**. `isShallow` — для `shallowRef`, `shallowReactive`, `shallowReadonly`.

```ts
isReadonly(readonly({}))        // true
isReadonly(computed(() => 1))   // true
isReadonly(computed({ get: () => 1, set: () => {} })) // false

isShallow(shallowRef({}))       // true
isShallow(shallowReadonly({}))  // true
```

## Сводная таблица

Схема: порядок проверок — сначала `isRef` (ref не является прокси), затем `isProxy`, `isReadonly`, `isShallow`.

```mermaid
flowchart TD
  V["значение на входе"] --> Q1{"флаг __v_isRef?"}
  Q1 -->|"да"| R["isRef = true: ref, computed, shallowRef"]
  Q1 -->|"нет"| Q2{"прокси Vue?"}
  Q2 -->|"нет"| N["обычный объект или чужой Proxy"]
  Q2 -->|"да"| Q3{"isReadonly?"}
  Q3 -->|"да"| RO["readonly или shallowReadonly, isReactive по флагу target"]
  Q3 -->|"нет"| RW["reactive или shallowReactive"]
  RO --> Q4{"isShallow?"}
  RW --> Q4
  Q4 -->|"да"| S1["только корень: shallow-вариант"]
  Q4 -->|"нет"| S2["глубокий граф"]```

| Предикат | `ref(1)` | `reactive({})` | `readonly({})` | `shallowRef({})` | `computed(get)` | `{ value: 1 }` |
|---|---|---|---|---|---|---|
| `isRef` | ✅ | ❌ | ❌ | ✅ | ✅ | ❌ |
| `isReactive` | ❌ | ✅ | ❌ / ✅* | ❌ | ❌ | ❌ |
| `isProxy` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `isReadonly` | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ |
| `isShallow` | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |

\* `isReactive(readonly(reactive({})))` → `true` (флаг с исходного объекта); `isReactive(readonly({}))` → `false`.

## Нюанс: ref внутри reactive

`reactive()` глубоко разворачивает ref-свойства, поэтому проверка «на месте» даёт неожиданный результат:

```ts
const state = reactive({
  count: ref(0),
  items: [ref(1), ref(2)],
  map: new Map([['k', ref(3)]])
})

isRef(state.count)        // false — свойство развёрнуто
state.count++             // как с числом, без .value

isRef(state.items[0])     // true — в массиве ref не разворачивается
isRef(state.map.get('k')) // true — в Map тоже

isRef(toRaw(state).count) // true — в хранилище всё ещё ref
```

| Контейнер | Ref разворачивается |
|---|---|
| Свойство reactive-объекта | да |
| Элемент reactive-массива | нет |
| Значение в `Map`/`Set` | нет |
| Свойство ref-объекта (`.value`) | нет |
| Свойство `shallowReactive` | нет |

Если композабл принимает `state.count` из reactive-объекта, он получит значение, а `state.items[0]` — ref. Полагаться на это в API нельзя: аргументы нормализуют через `MaybeRefOrGetter` + `toValue`.

## Пример type guard

```ts
import { isRef, ref, type Ref } from 'vue'

// value | Ref → Ref
function ensureRef<T>(value: T | Ref<T>): Ref<T> {
  return isRef(value) ? value : ref(value)
}

// чтение «в любом виде»
function readValue<T>(value: T | Ref<T>): T {
  return isRef(value) ? value.value : value
}

// состояние, ref или геттер (для плагина)
function resolveState<T>(source: T | Ref<T> | (() => T)): T {
  if (isRef(source)) return source.value
  if (typeof source === 'function') return (source as () => T)()
  return source
}
```

```ts
interface ThemeOptions { color: string | Ref<string> }

function createTheme(options: ThemeOptions) {
  const color = ensureRef(options.color) // дальше только ref
  return { color }
}
```

## Когда проверять в рантайме

| Ситуация | Зачем предикат |
|---|---|
| Публичный композабл | принять значение/ref/геттер без потери реактивности |
| Плагин или библиотека | не требовать конкретной формы состояния |
| `provide`/`inject` | payload приходит как `unknown` |
| Утилиты отладки, DevTools | распаковать состояние для отображения |
| Тесты | проверить, что вернулся ref, а не значение |
| Миграция | найти двойную обёртку или случайный `.value` |

```ts
// ❌ проверка по форме: ломается на DOM-элементах
if (typeof input === 'object' && input !== null && 'value' in input) {
  return input.value
}

// ✅ проверка по флагу Vue
if (isRef(input)) {
  return input.value
}
```

> [!warning] Предикаты не восстанавливают реактивность
> `isRef(count)` вернёт `false`, если `count` — снимок из деструктуризации. Проверка отвечает «это ref?», а не «это реактивно?». Для второго есть `isReactive`/`isProxy`, и только для прокси.

## Связанное

- [[Reactivity System]] — индекс функций реактивности
- [[ref & shallowRef]] — что такое ref и shallowRef
- [[reactive & shallowReactive]] — что попадает под `isReactive`
- [[readonly & shallowReadonly]] — `isReadonly` и readonly-прокси
- [[toRef, toRefs, toValue & unref]] — нормализация без ручных проверок
