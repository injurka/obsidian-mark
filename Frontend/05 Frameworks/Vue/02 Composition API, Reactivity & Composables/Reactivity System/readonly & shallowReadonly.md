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

# readonly & shallowReadonly

`readonly()` и `shallowReadonly()` создают прокси, через который нельзя писать. Это не копия и не заморозка: данные те же, меняется только доступ — запись блокируется, чтение продолжает отслеживаться. Основной сценарий — отдать наружу состояние, которое должно меняться только внутри модуля.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19.

## readonly()

```ts
function readonly<T extends object>(target: T): DeepReadonly<UnwrapNestedRefs<T>>
```

Принимает реактивный объект, обычный объект или ref. Возвращает прокси **того же** объекта, а не снимок.

```ts
import { reactive, readonly, watchEffect } from 'vue'

const original = reactive({ count: 0 })
const copy = readonly(original)

watchEffect(() => console.log(copy.count)) // чтение трекается
original.count++        // вотчер сработает: источник тот же
copy.count++            // [Vue warn] Set operation ... target is readonly
```

- **Глубина.** Вложенные свойства тоже только для чтения.
- **Ссылка.** `readonly(obj) === readonly(obj)` — прокси кэшируется в WeakMap.
- **Ref-свойства разворачиваются**, но развёрнутое значение тоже readonly.
- **Реактивность не ломается:** читатели зависят от исходного объекта.

```ts
const state = reactive({ user: { name: 'Аня', roles: ['admin'] } })
const safe = readonly(state)

safe.user.name = 'Боб'      // ❌ warning
safe.user.roles.push('ops') // ❌ warning: массив тоже readonly
```

## shallowReadonly()

```ts
function shallowReadonly<T extends object>(target: T): Readonly<T>
```

Только корневые свойства readonly. Вложенные объекты отдаются как есть, ref-свойства **не** разворачиваются.

```ts
import { ref, shallowReadonly } from 'vue'

const state = shallowReadonly({ foo: 1, nested: { bar: 2 }, count: ref(0) })
state.foo++              // ❌ warning
state.nested.bar++       // ✅ работает: защищён только корень
console.log(state.count) // RefImpl, а не 0
```

> [!warning] Только для корня
> `shallowReadonly` имеет смысл для корневого состояния компонента или модуля. Вкладывать его в глубоко реактивный объект не стоит: получится дерево с непоследовательной реактивностью.

## Сравнение

| | `readonly()` | `shallowReadonly()` | `reactive()` |
|---|---|---|---|
| Запись в корень | запрещена | запрещена | разрешена |
| Запись во вложенность | запрещена | разрешена | разрешена |
| Разворачивание ref | да | нет | да |
| Реактивное чтение | да | да | да |
| Стоимость | прокси на вложенность | один прокси | прокси на вложенность |
| Тип | `DeepReadonly<UnwrapNestedRefs<T>>` | `Readonly<T>` | `UnwrapNestedRefs<T>` |

Схема: что блокирует readonly-прокси и где защита обходится.

```mermaid
flowchart TD
  S["reactive-объект"] --> R["readonly(state)"]
  S --> SR["shallowReadonly(state)"]
  R --> R1["корень: запрет, warning в dev"]
  SR --> SR1["корень: запрет"]
  R1 --> R2["вложенность: тоже запрет"]
  SR1 --> SR2["вложенность: разрешена"]
  R2 --> R3["чтение: track работает"]
  R2 --> W["обход: запись мимо прокси"]
  SR2 --> W
  W --> W1["данные меняются, читатель видит"]
```

## isReadonly()

```ts
import { computed, isReadonly, reactive, readonly, shallowReadonly } from 'vue'

isReadonly(readonly({}))        // true
isReadonly(shallowReadonly({})) // true
isReadonly(computed(() => 1))   // true — computed без set readonly
isReadonly(reactive({}))        // false
```

`isReadonly` отвечает про **прокси**, а не про исходный объект: `isReadonly(toRaw(safe))` вернёт `false`.

## readonly и производительность

Плюсы: нет копирования (O(1)), прокси кэшируются, не нужны defensive copy на каждом слое.

Минусы: каждый доступ к вложенному объекту — лишний прокси-хоп (`get` → кэш → возможно создание прокси). На горячих путях это заметно. Глубокий `readonly` над большой структурой, которую читают в цикле, дороже `shallowReadonly`. `toRaw()` на каждом чтении убивает и кэш, и трекинг.

Практика: `readonly()` — границы модулей и сторов, `shallowReadonly()` — «шапки» больших данных. Если объект и так не меняется, дешевле `Object.freeze()` + `markRaw()`: прокси не создаётся, но и реактивности нет.

## Защита пропсов и сторов

**Пропсы.** `props` уже `shallowReadonly`: `props.foo = 1` даёт warning, `props.user.name = 'x'` — нет (вложенность не защищена).

```ts
props.modelValue = 'новое'          // ❌ warning и рассинхрон с родителем
emit('update:modelValue', 'новое')  // ✅ значение меняет владелец
```

**Provide/inject.** Провайдер отдаёт `readonly(state)`, запись — только через методы:

```ts
import { provide, reactive, readonly } from 'vue'

const state = reactive({ filters: { q: '' }, loading: false })
function setQuery(q: string) { state.filters.q = q }

provide('search', { state: readonly(state), setQuery })
```

**Pinia.** Стор реактивен и мутируем снаружи; на границе можно обернуть: `const safeUser = readonly(user)`. Но `readonly` не отбирает методы: `safeUser.setName()` вызовется и изменит состояние. Это защита от случайной записи, а не система прав.

## Пример: иммутабельный store

```ts
// stores/counter.ts
import { computed, reactive, readonly } from 'vue'

const state = reactive({ count: 0, history: [] as number[] })
const double = computed(() => state.count * 2)

function increment(step = 1) {
  state.count += step
  state.history.push(state.count)
}

export function useCounterStore() {
  // наружу только чтение, запись — через действия
  return { state: readonly(state), double: readonly(double), increment }
}
```

```vue
<script setup lang="ts">
import { useCounterStore } from '@/stores/counter'
const { state, double, increment } = useCounterStore()
// ❌ state.count++ — warning; ✅ increment()
</script>

<template>
  <button @click="increment()">{{ state.count }} / {{ double }}</button>
</template>
```

Для SSR паттерн опасен: модульный singleton протекает между запросами, там нужен Pinia или `useState` из Nuxt.

## readonly вокруг reactive и ref

```ts
import { reactive, readonly, ref, shallowReadonly } from 'vue'

const r = reactive({ n: 1 })
readonly(r).n++ // ❌

const count = ref(0)
const roCount = readonly(count) // readonly ref
roCount.value++                 // ❌
count.value++                   // ✅ сам ref меняется
console.log(roCount.value)      // 1

const plain = readonly({ a: 1 }) // запись запрещена, трекинга нет: объект не реактивен
const sr = shallowReadonly(r)    // защищён только корень
```

> [!tip] readonly(ref) — это readonly ref
> Его можно передать туда, где ожидают `Ref<T>`: запись заблокирована, чтение реактивно. Внутри `reactive()` он развернётся, но развёрнутое значение будет readonly.

## Dev-варнинги при мутации

В dev каждая запись печатает `[Vue warn] Set operation on key "count" failed: target is readonly.` В production запись **молча игнорируется** — ни ошибки, ни warning. Код, который в dev «ругался, но работал», в проде просто не изменит данные.

```ts
const config = readonly({ debug: false })
config.debug = true // dev: warning; prod: тишина и false
```

Нужна жёсткая гарантия — `Object.freeze()` (падение в strict mode) или явное API с методами. `readonly` — инструмент разработчика, не механизм безопасности.

## Где readonly не поможет

| Обход | Почему работает |
|---|---|
| Запись через исходный объект | readonly — второй прокси к тому же target |
| `toRaw(safe).count++` | возвращает оригинал без защиты |
| Вложенность в `shallowReadonly` | защищён только корень |
| Массив, полученный до обёртки | ссылка сохраняет запись |
| Методы, меняющие состояние | `readonly` не фильтрует функции |

```ts
const state = reactive({ items: [] as string[] })
const raw = state.items   // ссылка на исходный массив
const safe = readonly(state)
raw.push('a')                  // ✅ проходит
console.log(safe.items.length) // 1 — защита не сработала
```

`readonly` защищает от случайной записи через конкретную ссылку, но не от мутации данных вообще. Для настоящей иммутабельности не отдавайте исходные ссылки.

## Связанное

- [[Reactivity System]] — индекс функций реактивности
- [[reactive & shallowReactive]] — что именно оборачивается
- [[computed]] — readonly по умолчанию, `isReadonly` → `true`
- [[Props & One-Way Data Flow]] — пропсы уже shallowReadonly
- [[State, Getters & Actions]] — как ограничить запись в Pinia-стор
