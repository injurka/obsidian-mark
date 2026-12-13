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

# toRef, toRefs, toValue & unref

Четыре утилиты для одной проблемы: реактивность теряется, когда значение вынимают из реактивного контейнера или когда композабл получает аргумент «может быть значением, ref или геттером». `toRef`/`toRefs` сохраняют связь с источником, `unref`/`toValue` разворачивают вход.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `toValue` и нормализующая сигнатура `toRef` — с 3.3.

## Проблема: деструктуризация убивает реактивность

```ts
import { reactive, toRefs } from 'vue'

const state = reactive({ count: 0, user: { name: 'Аня' } })

// ❌ примитив копируется по значению
const { count } = state
count++
console.log(state.count) // 0

// ⚠️ объект — прокси: мутации видны, замена ссылки — нет
const { user } = state
user.name = 'Боб'
state.user = { name: 'Вера' }
console.log(user.name) // 'Боб' — старая ссылка

// ✅ toRefs: каждая переменная — ref, связанный с полем
const { count: countRef } = toRefs(state)
countRef.value++
console.log(state.count) // 1
```

Тот же баг при возврате из композабла:

```ts
// ❌ возвращаем reactive и деструктурируем снаружи
function useFiltersBad() { return reactive({ q: '', page: 1 }) }
const { q } = useFiltersBad() // снимок

// ✅ возвращаем refs
function useFiltersGood() { return toRefs(reactive({ q: '', page: 1 })) }
const { q: qRef } = useFiltersGood() // Ref<string>
```

> [!info] Пропсы — особый случай
> С Vue 3.5 реактивный деструктуринг `defineProps()` стабилен: компилятор превращает `const { title } = defineProps<...>()` в геттеры. Работает только для пропсов и только в `<script setup>`.

Схема: где теряется связь при деструктуризации и как toRef и toRefs её сохраняют.

```mermaid
flowchart TD
  A["reactive state"] --> L["деструктуризация"]
  A --> T["toRefs, toRef"]
  L --> L1["копия примитива"]
  L1 --> L2["связь потеряна"]
  T --> T1["Ref на источник"]
  T1 --> T2["связь жива"]
  G["toRef(() => props.foo)"] --> G1["readonly ref"]
  U["unref, toValue"] --> U1["снимок значения"]
  U1 --> U2["реактивно в watch"]
```

## unref

```ts
function unref<T>(ref: T | Ref<T>): T
```

Сахар для `isRef(val) ? val.value : val`. Геттеры **не** вызывает.

```ts
unref(1)      // 1
unref(ref(1)) // 1

function useTitle(title: string | Ref<string>) {
  document.title = unref(title) // гарантированно string
}
```

Это разовый снимок. Если значение будет читаться позже (в вотчере, обработчике), снимок устареет — нужен `toValue`.

## toRef

### Нормализация значения / ref / геттера (3.3+)

```ts
function toRef<T>(value: T): T extends () => infer R
  ? Readonly<Ref<R>>
  : T extends Ref ? T : Ref<UnwrapRef<T>>
```

```ts
toRef(existingRef)     // вернёт тот же ref
toRef(() => props.foo) // readonly ref, геттер вызывается при чтении .value
toRef(1)               // ref(1)
```

Геттерная форма — рекомендуемый способ прокинуть prop в композабл: ref живой, записать нельзя.

### Свойство объекта

```ts
function toRef<T extends object, K extends keyof T>(
  object: T, key: K, defaultValue?: T[K]
): ToRef<T[K]>
```

```ts
const state = reactive({ foo: 1 })
const foo = toRef(state, 'foo')

foo.value++     // state.foo === 2
state.foo++     // foo.value === 3

// не то же самое, что ref(state.foo): там значение копируется
const snapshot = ref(state.foo)
state.foo++
console.log(snapshot.value) // 2 — связи нет
```

Третий аргумент `toRef(obj, key, default?)` задаёт значение по умолчанию, если свойства ещё нет — это делает `toRef` пригодным для опциональных полей, которые `toRefs` не увидит.

## toRefs

```ts
function toRefs<T extends object>(object: T): { [K in keyof T]: ToRef<T[K]> }
```

```ts
const state = reactive({ foo: 1, bar: 'x' })
const refs = toRefs(state) // { foo: Ref<number>, bar: Ref<string> }

state.foo++
console.log(refs.foo.value) // 2
refs.bar.value = 'y'
console.log(state.bar)      // 'y'
```

Ограничения: создаёт refs только для **enumerable** свойств, существующих на момент вызова; для массива вернёт объект с числовыми ключами, а не массив; для одного поля дешевле `toRef(state, 'foo')`. Возврат `toRefs(state)` из композабла — стандартный способ не потерять реактивность при деструктуризации.

## toValue (3.3+)

```ts
function toValue<T>(source: T | Ref<T> | (() => T)): T
```

Как `unref`, но ещё и вызывает геттер:

```ts
toValue(1)        // 1
toValue(ref(1))   // 1
toValue(() => 1)  // 1 — геттер вызван
```

```ts
import type { MaybeRefOrGetter } from 'vue'

function useFeature(id: MaybeRefOrGetter<number>) {
  watch(() => toValue(id), (value) => {
    // реагируем на изменение id в любой форме
  })
}

useFeature(1)
useFeature(ref(1))
useFeature(() => props.id)
```

> [!warning] `toValue` — не «сделать реактивным»
> Функция читает текущее значение. Реактивность появится только внутри эффекта: `watch(() => toValue(x))`, `computed(() => toValue(x))`. Вызов в теле `setup` даст снимок.

## Сравнение

| Функция | Принимает | Возвращает | Связь | Типичное место |
|---|---|---|---|---|
| `unref(x)` | значение или ref | значение | нет, снимок | быстрый доступ к `.value` |
| `toRef(() => expr)` | геттер | `Readonly<Ref<T>>` | да, при чтении | prop в композабл |
| `toRef(obj, key, default?)` | объект + ключ | `Ref<T>` | да, двусторонняя | одно поле reactive |
| `toRefs(obj)` | reactive-объект | объект refs | да, двусторонняя | вернуть состояние |
| `toValue(x)` | значение, ref, геттер | значение | нет, но вызывает геттер | аргументы `MaybeRefOrGetter` |

## Пример composable с toValue

```ts
// composables/useSearch.ts
import { ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

export function useSearch(query: MaybeRefOrGetter<string>, delay = 300) {
  const results = ref<string[]>([])
  const loading = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(
    // toValue превращает ref/геттер/строку в строку внутри эффекта,
    // поэтому зависимость отслеживается корректно
    () => toValue(query),
    (q) => {
      clearTimeout(timer)
      loading.value = true
      timer = setTimeout(async () => {
        results.value = await searchApi(q)
        loading.value = false
      }, delay)
    },
    { immediate: true }
  )

  return { results, loading }
}
```

Вызов: `useSearch(toRef(() => props.term))`. Геттерная форма лучше `toRef(props, 'term')`: нельзя случайно записать в prop и корректно реагирует на замену значения родителем.

## Подводные камни

- **`toRef` на обычном объекте.** `toRef(plainObj, 'x')` создаст ref без синхронизации: источник не реактивен, trigger'ить некому.
- **`toRefs` до создания полей.** Динамически добавленные поля не попадут; используйте `toRef(obj, key)`.
- **Запись в `toRef(props, 'x')`** — это запись в prop: dev-warning и рассинхрон. Нужна двусторонность — `computed({ get, set })` или `defineModel`.
- **`toRefs(readonly(state))`** даёт refs только для чтения — удобно для публичного API композабла.
- **Снимок в `watch`.** `watch(count, ...)`, где `count` — результат деструктуризации, не сработает никогда.

## Практика

**Упражнение.** Починить композабл фильтров, который теряет реактивность при деструктуризации, и расширить его до `MaybeRefOrGetter` — 30–40 минут.

1. Напишите `useFilters()`, возвращающий `reactive({ q: '', page: 1 })`. В компоненте возьмите `const { q, page } = useFilters()` и покажите, что `page` не обновляется после `next()`.
2. Поменяйте возврат на `toRefs(state)`; проверьте, что деструктуризация сохраняет связь в обе стороны и `state.page` с `refs.page.value` не расходятся.
3. Добавьте `useSearch(query: MaybeRefOrGetter<string>)`: внутри `watchEffect` читайте `toValue(query)`. Прогоните три вызова — строка, `ref`, геттер `() => props.term` — и убедитесь, что все реагируют на изменение.
4. Воспроизведите баг снимка: `const value = unref(query)` в теле `setup` против `toValue(query)` внутри `watchEffect`. Зафиксируйте, в каком случае значение устаревает.

**Критерий готовности:**
- Тест: `refs.page.value++` меняет исходный `state.page`, и наоборот.
- `useSearch` перезапускается при смене `ref` и при изменении `props.term`; вариант с `unref` в `setup` — нет.

**Вопросы для самопроверки.**
1. Чем `toRef(obj, 'key')` отличается от `ref(obj.key)`?
   <details><summary>Ответ</summary>`toRef` возвращает ref, связанный с полем: чтение и запись идут в источник. `ref(obj.key)` копирует значение, поэтому после изменения поля отдаёт устаревший снимок.</details>
2. Почему `toValue` вне эффекта не делает значение реактивным?
   <details><summary>Ответ</summary>Он просто читает текущее значение. Подписка возникает только тогда, когда чтение происходит внутри активного эффекта — `watchEffect`, геттера `watch` или `computed`.</details>
3. Что делает `toRefs` с полями, добавленными позже, и с массивом?
   <details><summary>Ответ</summary>`toRefs` обходит enumerable-свойства на момент вызова, поэтому новые поля в результат не попадут — для них есть `toRef(obj, 'key', default)`. Для массива вернётся объект с числовыми ключами, а не массив.</details>

## Связанное

- [[Reactivity System]] — индекс функций реактивности
- [[ref & shallowRef]] — что возвращают toRef/toRefs
- [[reactive & shallowReactive]] — источники для toRefs
- [[computed]] — `ComputedRef` и writable computed для пропсов
- [[Rules for Composables]] — как оформлять аргументы композаблов
