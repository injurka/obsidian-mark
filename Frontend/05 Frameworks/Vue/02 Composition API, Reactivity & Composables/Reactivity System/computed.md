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

# computed

`computed()` создаёт производное значение: геттер выполняется лениво и кэшируется, пересчёт идёт только при изменении реактивных зависимостей. Это основной способ убрать вычисления из шаблона и не дублировать их в `watch`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode, alien-signals).

## Сигнатура

```ts
// только чтение
function computed<T>(
  getter: (oldValue: T | undefined) => T,
  debuggerOptions?: DebuggerOptions
): Readonly<Ref<Readonly<T>>>

// writable
function computed<T>(options: {
  get: (oldValue: T | undefined) => T
  set: (value: T) => void
}): Ref<T>
```

Возвращается **computed ref**, а не значение: в `<script setup>` читаем `.value`, в шаблоне — без `.value`.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
const price = ref(1200)
const quantity = ref(3)
const total = computed(() => price.value * quantity.value)
</script>

<template>
  <p>Итого: {{ total }}</p>
</template>
```

## computed vs метод

| | `computed` | метод / функция |
|---|---|---|
| Кэш | да, по зависимостям | нет |
| Пересчёт | при изменении зависимостей | при каждом вызове |
| Зависимости | собираются при чтении | собираются при вызове |
| Когда брать | производное состояние, читается несколько раз | событие, параметры, разовый расчёт |

```ts
const items = ref([1, 2, 3])

function sum() { return items.value.reduce((a, n) => a + n, 0) } // ❌ каждый рендер
const sum2 = computed(() => items.value.reduce((a, n) => a + n, 0)) // ✅ по зависимостям
```

На дорогих операциях (фильтрация, сортировка, агрегация) разница заметна; на одном поле — нет, и метод честнее: не создаёт лишнюю реактивную сущность.

## Кэширование и ленивость

1. **Ленивость** — геттер не выполняется при создании, только при первом чтении `.value`.
2. **Кэш** — повторное чтение отдаёт сохранённый результат, пока зависимости «чистые». Изменение зависимости помечает computed грязным, но пересчёт запускает следующий читатель.

```ts
const count = ref(1)
const doubled = computed(() => { console.log('вычисление'); return count.value * 2 })

doubled.value // 'вычисление', 2
doubled.value // 2, из кэша
count.value = 2 // геттер ещё не выполнялся
doubled.value // 'вычисление', 4
```

Следствия: computed, который никто не читает, ничего не стоит; геттер может не выполниться ни разу (ветка `v-if`); число вызовов за тик не гарантировано. Цепочки computed работают так же — инвалидация по всей цепочке, вычисление при чтении последнего звена.

Схема: жизненный цикл значения computed — первый расчёт, кэш, инвалидация и пересчёт.

```mermaid
sequenceDiagram
  participant C as Компонент
  participant R as ref count
  participant M as computed doubled
  participant G as Геттер
  C->>M: читает doubled.value
  M->>G: первый запуск
  G->>R: читает count.value
  R-->>G: 1 и track зависимости
  G-->>M: 2
  M-->>C: 2, значение в кэше
  C->>M: повторное чтение
  M-->>C: 2 из кэша
  R->>M: count.value = 2, trigger
  Note over M: кэш помечен грязным
  C->>M: читает doubled.value
  M->>G: пересчёт
  G-->>M: 4
  M-->>C: 4
```

## Какие зависимости отслеживаются

Зависимости — всё, что геттер прочитал через реактивный прокси **синхронно**. Набор собирается заново при каждом пересчёте, поэтому условные ветки не «залипают»: пока `showDetails` равно `false`, изменение `user.email` не инвалидирует `summary`. Асинхронность внутри геттера не работает: прочитанное после `await` в зависимости не попадёт, а геттер вернёт `Promise`.

## Writable computed (get / set)

Запись в computed транслируется в изменение источника:

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'

const firstName = ref('Иван')
const lastName = ref('Петров')

const fullName = computed({
  get: () => `${firstName.value} ${lastName.value}`,
  set: (value: string) => {
    const [first = '', last = ''] = value.trim().split(/\s+/)
    firstName.value = first
    lastName.value = last
  }
})
</script>

<template>
  <input v-model="fullName" />
</template>
```

`v-model` на computed — самый частый случай. Альтернатива — `defineModel()` (stable с 3.4), если значение живёт в дочернем компоненте.

## computed с геттерами и сеттерами в классах

**Аксессоры класса внутри `reactive()`.** `this` внутри геттера/сеттера — прокси, поэтому чтения трекаются, записи триггерят:

```ts
import { reactive } from 'vue'

class Cart {
  items: { price: number; qty: number }[] = []
  discount = 0

  get subtotal() { return this.items.reduce((s, i) => s + i.price * i.qty, 0) }
  get total() { return this.subtotal * (1 - this.discount) }
  set total(value: number) {
    // обратная операция: подбираем скидку под желаемую сумму
    this.discount = this.subtotal === 0 ? 0 : 1 - value / this.subtotal
  }
}

const cart = reactive(new Cart())
cart.items.push({ price: 100, qty: 2 })
console.log(cart.total) // 200
cart.total = 150
console.log(cart.discount) // 0.25
```

**`computed({ get, set })` как поле класса** — когда нужен ref, который отдают в шаблон или другой композабл. Такой `computed` создаётся один раз вместе с экземпляром и живёт в его scope:

```ts
import { computed, ref } from 'vue'

class PriceService {
  private base = ref(1000)
  readonly total = computed({
    get: () => Math.round(this.base.value * 1.2),
    set: (v: number) => { this.base.value = Math.round(v / 1.2) }
  })
}
```

## Типизация ComputedRef

```ts
import { computed, ref, type ComputedRef, type WritableComputedRef } from 'vue'

const count = ref(0)
const doubled = computed(() => count.value * 2)      // ComputedRef<number>
const label = computed<string>(() => String(count.value))
const query: WritableComputedRef<string> = computed({
  get: () => label.value,
  set: (v: string) => { count.value = Number(v) }
})

function useCounter(source: ComputedRef<number>) {
  return source.value * 10
}
```

`ComputedRef<T>` — readonly, `WritableComputedRef<T>` — computed с `set` (по типу `Ref<T>`), фактический тип `computed(getter)` — `Readonly<Ref<Readonly<T>>>`. Для аргументов композаблов обычно достаточно `MaybeRefOrGetter<T>` — см. [[toRef, toRefs, toValue & unref]].

## Отладка

Второй аргумент принимает `onTrack` и `onTrigger`; оба работают **только в dev-сборке**:

```ts
const total = computed(() => price.value * quantity.value, {
  onTrack(e) { debugger },   // чтение зависимости
  onTrigger(e) { debugger }  // мутация, инвалидирующая computed
})
```

`event` содержит `target`, `key`, `type`. Это ловит лишние зависимости: например, computed читает `route.query` и пересчитывается на каждой навигации. Значение и кэш видны в DevTools — см. [[Debugging Reactivity]].

## computed и side effects — нельзя

Геттер обязан быть чистым: только чтение реактивного состояния.

```ts
// ❌ запрос в геттере: выполнится столько раз, сколько читателей
const user = computed(async () => (await fetch(`/api/users/${id.value}`)).json())
// ❌ мутация другого состояния: эффект на каждом чтении
const doubled = computed(() => { total.value = count.value * 2; return total.value })
// ❌ DOM в геттере: на сервере его нет, в браузере он может быть не готов
const height = computed(() => el.value?.offsetHeight ?? 0)
```

Почему плохо: геттер может не выполниться вовсе (ленивость), не повториться при кэше, выполниться несколько раз за тик (несколько читателей) и вызвать цикл инвалидации. Для эффектов — `watch`/`watchEffect`, для «вычислить и записать» — writable computed.

## computed в Vapor (3.6 RC)

> [!warning] 3.6 RC, не для продакшена
> Миграцию существующих компонентов официально не рекомендуют.

API тот же: `computed` ленив и кэширующ. Меняется читатель: в обычном Vue это рендер-функция компонента, в Vapor — мелкогранулярные `renderEffect`, привязанные к конкретным узлам; один computed может читать несколько эффектов. Геттер может выполниться 0, 1 или N раз — побочных эффектов в нём быть не должно. `getCurrentInstance()` в Vapor возвращает `null`, поэтому `onRenderTracked` недоступен; используйте `onTrack`/`onTrigger`. Ядро 3.6 переписано на alien-signals, семантика `computed` сохранена.

## Частые ошибки

| Симптом | Причина | Лечение |
|---|---|---|
| В консоли `ComputedRefImpl` | забыли `.value` вне шаблона | `.value` или `toValue()` |
| Значение «застыло» | нереактивные зависимости (`Date.now()`, обычная переменная) | сделать источник реактивным |
| Лишние перерисовки | новый объект/массив на каждое чтение | мемоизация, разделение computed |
| `Promise { <pending> }` | async-геттер | `watch` + ref |
| Бесконечный цикл | запись в зависимость внутри геттера | вынести в `watch` |

## Практика

**Упражнение.** Доказать на числах, что `computed` кэширует, и переписать фильтр на writable computed — 30 минут.

1. Заведите `items` (200 объектов), `query`, `sort`, а также несвязанный `theme`. Выведите в шаблоне `filtered()` как **метод** с `console.count('filter')` и кнопкой, меняющей `theme`: посчитайте вызовы.
2. Переведите фильтрацию на `computed(() => ...)`. Убедитесь, что смена `theme` больше не запускает геттер, а повторное чтение в шаблоне и в обработчике не добавляет вызовов.
3. Измените `query` дважды за один тик и прочитайте значение. Зафиксируйте, сколько раз выполнился геттер: пересчёт идёт на читателе, а не на записи.
4. Сделайте `computed({ get, set })` для диапазона цен (строка `'10-20'` с `v-model` на `<input>`) и проверьте, что запись меняет `min`/`max`, а не сам computed.

**Критерий готовности:**
- `console.count` метода растёт на каждый рендер, у computed — только после изменения `query`/`sort`/`items`, не больше одного раза на чтение.
- `v-model` на writable computed меняет `min` и `max`, а значение диапазона остаётся производным.

**Вопросы для самопроверки.**
1. Чем `computed` отличается от метода, вызванного в шаблоне?
   <details><summary>Ответ</summary>Computed кэширует результат по зависимостям и пересчитывается только после их изменения; метод выполняется на каждый рендер и на каждый вызов. Зависимости computed собираются при чтении, у метода — при вызове.</details>
2. Почему после `count.value = 2` геттер не выполняется сразу?
   <details><summary>Ответ</summary>Запись только помечает computed грязным (инвалидация), а пересчёт запускает следующий читатель. Поэтому геттер может не выполниться ни разу, а число его вызовов за тик не гарантировано.</details>
3. Computed возвращает новый массив с теми же данными — что с `watch` и дочерним компонентом?
   <details><summary>Ответ</summary>После пересчёта identity меняется, поэтому `watch` сработает, даже если содержимое совпадает, а дочерний компонент получит новый prop и обновится. Если это дорого — разделяйте computed или сравнивайте по содержимому.</details>

## Связанное

- [[Reactivity System]] — индекс функций реактивности
- [[ref & shallowRef]] — база, на которой строится computed
- [[watch]] и [[watchEffect]] — где живут побочные эффекты
- [[readonly & shallowReadonly]] — почему computed только для чтения
- [[toRef, toRefs, toValue & unref]] — нормализация значений и геттеров
