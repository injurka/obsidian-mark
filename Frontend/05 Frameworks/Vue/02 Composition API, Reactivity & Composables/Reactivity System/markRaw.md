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

# markRaw

`markRaw()` помечает объект как «никогда не оборачивать в реактивный прокси». Возвращает тот же объект, ничего не копирует. Нужен там, где реактивность не просто бесполезна, а вредна: сторонние инстансы, неизменяемые данные, огромные списки.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19. API не менялся с 3.0.

## Что делает

```ts
function markRaw<T extends object>(value: T): T
```

```ts
import { markRaw, reactive, isReactive } from 'vue'

const foo = markRaw({})
console.log(isReactive(reactive(foo))) // false

// флаг сохраняется и внутри других реактивных объектов
const bar = reactive({ foo })
console.log(isReactive(bar.foo)) // false
```

Внутри Vue ставит на объект скрытый флаг `__v_skip`. `reactive()` и `readonly()` видят флаг и возвращают объект как есть — без прокси. Флаг неперечислимый, в JSON и в `Object.keys()` не попадает.

Схема: решение принимается по флагу `__v_skip` в момент первого оборачивания — поэтому порядок `markRaw` и `reactive` определяет результат.

```mermaid
flowchart TD
  OBJ["объект попадает в реактивный контейнер"] --> S1{"флаг __v_skip стоит"}
  S1 -->|"да, markRaw вызван раньше"| RAW["возвращается сам объект, прокси нет"]
  S1 -->|"нет"| S2{"объект заморожен через Object.freeze"}
  S2 -->|"да"| RAW
  S2 -->|"нет"| S3{"прокси уже создан и лежит в WeakMap"}
  S3 -->|"да"| OLD["reactive вернёт прежний прокси, markRaw не поможет"]
  S3 -->|"нет"| S4{"какой контейнер"}
  S4 -->|"ref или reactive"| DEEP["прокси на объект и всю вложенность"]
  S4 -->|"shallowRef"| SH1["значение остаётся сырым, трекается замена .value"]
  S4 -->|"shallowReactive"| SH2["прокси только на корень"]
  DEEP --> MUT["правка полей трекается, UI обновляется"]
```

## Когда нужно

| Сценарий | Почему реактивность вредна |
|---|---|
| Сторонний инстанс: Chart.js, Leaflet, CodeMirror, Yandex Maps, Three.js | прокси ломает внутренние проверки `instanceof`/identity, а глубокий обход тормозит инициализацию |
| Иммутабельные данные: конфиг, словарь, замороженный JSON | меняться не будут, а прокси-хопы на каждом чтении остаются |
| Большие списки, которые заменяются целиком | глубокий обход не нужен: ссылка меняется — UI обновляется |
| Объекты, которые нельзя проксировать | DOM-узлы, `Map`/`Set` с тысячами записей, классы с приватными полями |

Противопоказание одно: если от изменений объекта должен обновляться UI — `markRaw` не подходит.

## Пример: карта и чарт

```vue
<script setup lang="ts">
import { ref, markRaw, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import { Chart } from 'chart.js/auto'

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
// инстанс чарта не должен становиться реактивным
const chart = ref<Chart | null>(null)

onMounted(() => {
  chart.value = markRaw(new Chart(canvas.value!, {
    type: 'line',
    data: { labels: [], datasets: [] }
  }))
})

onBeforeUnmount(() => {
  chart.value?.destroy()
  chart.value = null
})
</script>

<template>
  <canvas ref="canvas" />
</template>
```

Без `markRaw` Chart.js получит прокси и начнёт вести себя непредсказуемо: внутренние кэши и сравнения ссылок перестанут совпадать, а глубокая обёртка обойдёт весь граф чарта при первом же чтении.

То же для карты и для коллекций:

```ts
import L from 'leaflet'
import { shallowRef, markRaw } from 'vue'

const map = shallowRef<L.Map | null>(null)
map.value = markRaw(L.map(el.value!))

// Map/Set с большим количеством записей: реактивность не нужна,
// а collection-хендлеры Vue добавляют накладные расходы
const tileCache = markRaw(new Map<string, ImageBitmap>())
```

> [!tip] `markRaw` + `shallowRef` — рабочая пара
> `markRaw` защищает объект от обёртки, `shallowRef` не даёт Vue обходить его при присваивании. Вместе они дают «тупое» хранение инстанса с реактивностью только на замену `.value`.

## markRaw vs shallowRef

| | `markRaw(obj)` | `shallowRef(obj)` |
|---|---|---|
| Что делает | запрещает проксировать объект | делает реактивным только `.value`, вложенность не трогает |
| Реакция на мутацию полей | нет | нет |
| Реакция на замену `.value` | зависит от контейнера: обычный `ref` всё равно обернёт | да |
| Глубина | навсегда для этого объекта | на уровне ref |
| Типичный кейс | инстанс библиотеки, конфиг | большие данные, замена целиком |

```ts
// shallowRef: замена .value обновит UI, мутация полей — нет
const state = shallowRef({ count: 0 })
state.value.count++      // UI не обновится
state.value = { count: 1 } // обновится

// markRaw: объект не станет прокси, даже если положить его в обычный ref
const raw = markRaw({ count: 0 })
const r = ref(raw)
console.log(isReactive(r.value)) // false
```

Комбинация нужна, когда объект большой **и** является инстансом: `shallowRef(markRaw(instance))`.

## Почему не работает на уже реактивном объекте

```ts
import { reactive, markRaw, isReactive } from 'vue'

const state = reactive({ nested: { value: 1 } })
const marked = markRaw(state)

console.log(marked === state) // true
console.log(isReactive(marked)) // true — прокси уже создан
marked.nested.value = 2       // доступ по-прежнему трекается
```

Причина в порядке действий: `reactive()` создаёт прокси и кладёт его в кэш (WeakMap по исходному объекту). `markRaw()` лишь ставит флаг на target — но прокси уже существует, и вернуть «сырой» объект он не может. `reactive()` для уже проксированного значения вообще возвращает тот же прокси, не заглядывая в флаг.

Правильный порядок — пометить **до** первого `reactive()`/`ref()`:

```ts
// ✅ сначала markRaw, потом в реактивный контейнер
const chart = markRaw(new Chart(canvas, config))
const state = reactive({ chart })

// ❌ флаг ставится слишком поздно
const state2 = reactive({ chart: new Chart(canvas, config) })
markRaw(state2.chart) // прокси уже создан
```

Вытащить оригинал из готового прокси можно только через `toRaw()`, и это не отменяет реактивность — это просто доступ к target:

```ts
import { toRaw } from 'vue'
const rawInstance = toRaw(state.chart) // тот же объект, но без прокси
```

## Предупреждения

**Identity hazards.** Флаг действует только на сам объект, не на вложенные. Если положить вложенный объект `foo.nested` в reactive-контейнер, при чтении вернётся прокси, и сравнение по ссылке сломается:

```ts
const foo = markRaw({ nested: {} })
const bar = reactive({ nested: foo.nested })

console.log(foo.nested === bar.nested) // false — разные объекты
```

Это редко, но приводит к трудноуловимым багам: `Map`/`Set` по таким объектам, `indexOf`, `===` в условиях.

**Компонент в reactive.** Vue в dev-режиме предупреждает, если компонент попал в реактивный объект:

```text
[Vue warn] Vue received a Component that was made a reactive object.
This can lead to unnecessary performance overhead and should be avoided
by marking the component with `markRaw` or using `shallowRef` instead of `ref`.
```

Типичный источник — хранение определений компонентов в `reactive`-состоянии или `markRaw` забыт при динамическом импорте.

**Потеря наблюдаемости.** `markRaw`-объект не виден в DevTools как реактивное состояние, и изменения в нём не попадут в timeline. Для инстансов это нормально, для бизнес-данных — потеря отладочности.

## Когда не надо

- Не помечайте `markRaw` обычные объекты состояния «на всякий случай»: вы теряете реактивность, а выигрыш нулевой.
- Не используйте `markRaw` как замену `shallowRef`, если проблема была в глубоком обходе, а не в проксировании.
- Не пытайтесь «починить» уже обёрнутый объект — пересоздайте контейнер.
- Для неизменяемых данных дешевле `Object.freeze()`: Vue и так не оборачивает нерасширяемые объекты, а `freeze` ещё и запрещает запись.

```ts
// замороженный конфиг: ни прокси, ни мутаций
const FEATURE_FLAGS = Object.freeze({
  newCheckout: true,
  betaSearch: false
})
```

## Связанное

- [[Reactivity System]] — индекс функций реактивности
- [[ref & shallowRef]] — shallowRef как альтернатива для больших данных
- [[reactive & shallowReactive]] — где создаётся прокси и почему кэшируется
- [[Optimizing Large Reactive Objects]] — производительность больших структур
- [[isRef & isReactive]] — как проверить, что объект остался сырым
