---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/watchers
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Debugging Reactivity

Реактивность ломается тихо: значение просто не обновляется, ошибок нет. Задача заметки — набор инструментов, чтобы за минуту ответить: «какая зависимость вызвала перерисовку» и «почему изменения не видны».

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19. Отладочные хуки работают только в dev-сборке и не вызываются при SSR.

Схема: один цикл рендера — `track` фиксирует прочитанные зависимости, `trigger` показывает мутацию, `debugger` останавливает выполнение в обеих точках.

```mermaid
sequenceDiagram
  participant C as Компонент
  participant E as Render effect
  participant S as Реактивное состояние
  participant T as onRenderTracked
  participant G as onRenderTriggered
  C->>E: первый рендер
  E->>S: чтение items.value
  S-->>T: track, type get, key items
  E->>S: чтение filter.value
  S-->>T: track, type get, key filter
  Note over T: debugger показывает, что прочитал рендер
  C->>S: items.value.push(item)
  S-->>G: trigger, type add, key items
  G->>G: debugger в стеке мутации
  G-->>E: компонент в очереди на обновление
  E->>S: повторное чтение items.value
  S-->>T: track снова, цикл замкнулся
```

## Инструменты

| Инструмент | Отвечает на вопрос | Ограничения |
|---|---|---|
| `onRenderTracked` | какие зависимости прочитал рендер | dev-only, много шума |
| `onRenderTriggered` | какая мутация запустила перерисовку | dev-only |
| `onTrack`/`onTrigger` у `watch` | что читает и что триггерит вотчер | dev-only |
| `onTrack`/`onTrigger` у `computed` | почему computed пересчитался | dev-only |
| Vue DevTools | состояние, timeline, профилировщик | только браузер |
| `toRaw` + `console.log` | что лежит в оригинале без прокси | не показывает зависимости |

## onRenderTracked и onRenderTriggered

```ts
import { onRenderTracked, onRenderTriggered } from 'vue'

onRenderTracked((event) => {
  // каждая реактивная зависимость, прочитанная при рендере
  console.log('track', event.type, event.key, event.target)
})

onRenderTriggered((event) => {
  // мутация, которая поставила компонент в очередь на обновление
  debugger
})
```

```ts
type DebuggerEvent = {
  effect: ReactiveEffect
  target: object
  type: 'get' | 'has' | 'iterate' | 'set' | 'add' | 'delete' | 'clear'
  key: any
  newValue?: any
  oldValue?: any
  oldTarget?: Map<any, any> | Set<any>
}
```

Рецепт «кто меня перерисовывает»: `debugger` в `onRenderTriggered`, воспроизвести действие, посмотреть стек. В `event.target` и `event.key` будет конкретное поле.

```ts
// фильтр только по интересующему ключу
onRenderTriggered((e) => { if (e.key === 'items') debugger })
```

> [!warning] Не оставляйте в продакшене
> В production-сборке хуки не вызываются, но код и импорты остаются. Временную диагностику комментируйте, а не полагайтесь на tree-shaking.

## debugger в watch

```ts
watch(source, (value) => {
  debugger // остановка в момент срабатывания
}, {
  onTrack(e) { debugger },   // какие зависимости собрал вотчер
  onTrigger(e) { debugger }  // какая мутация его запустила
})
```

`onTrack` ловит лишние зависимости: видно, что вотчер подписался на весь `route`, а не на `route.params.id`.

```ts
// ❌ подписка на весь объект: срабатывает на query, hash, meta
watch(() => route, reload)

// ✅ только нужный параметр
watch(() => route.params.id, reload)
```

## Vue DevTools

1. **Components** — состояние компонента, включая refs и computed. Значение в панели меняется, а UI нет — проблема в рендере (условие, `v-memo`, ключ), не в реактивности.
2. **Timeline** — последовательность мутаций, обновлений и вызовов вотчеров. Видно, что вотчер сработал, но DOM не обновился.
3. **Profiler / Performance** — кто перерисовывается и сколько это стоит; в Vite-плагине есть отдельная вкладка профиля.
4. **Pinia** — состояние сторов и время мутаций.

Подключение — [[Vue DevTools (Standalone & Vite Plugin)]].

> [!tip] Dev работает, prod нет
> Почти всегда дело в коде, который выполняется только в dev (валидация, warning, который маскировал ошибку). Проверяйте `import.meta.env.DEV`, а не «на глаз».

## Почему «не обновляется»: чеклист

| Симптом | Причина | Как чинить |
|---|---|---|
| Значение в консоли меняется, UI нет | потеряна реактивность при деструктуризации | `toRefs`, `toRef` |
| Вложенное поле не видно | `shallowRef`/`shallowReactive` | заменить `.value` целиком |
| Объект не реактивен вообще | `markRaw`, `Object.freeze`, `toRaw` | убрать `markRaw`/`freeze` |
| Вотчер не срабатывает | источник — снимок, а не ref/getter | передать ref или `() => state.x` |
| Computed «застыл» | нереактивные зависимости | сделать источник реактивным |
| Нет обновления после `await` | эффект создан вне scope | создавать эффекты синхронно в `setup` |
| Prop изменился, ребёнок нет | ребёнок кэширует значение в локальном `ref` | `watch` на prop или `computed` |
| `ref` в шаблоне всегда `null` | элемент под `v-if` или не смонтирован | проверка на `null`, `onMounted` |
| Массив не перерисовывается | мутация raw-массива, полученного до обёртки | мутировать через прокси |
| Всё работает, но лагает | глубокий вотчер на большой структуре | сузить источник, `deep: 1`, дебаунс |

### Детали по частым случаям

**Потеря реактивности.**

```ts
const state = reactive({ count: 0 })
const { count } = state      // ❌ снимок
const { count } = toRefs(state) // ✅ ref, связанный с полем
```

**`shallowRef` и вложенность.**

```ts
const state = shallowRef({ nested: { value: 1 } })
state.value.nested.value++          // UI не обновится
state.value = { nested: { value: 2 } } // обновится
```

**`Object.freeze`.** Vue не оборачивает нерасширяемые объекты: `reactive(Object.freeze({}))` вернёт тот же замороженный объект без реактивности. В dev будет предупреждение `value cannot be made reactive`.

**Замена reactive-объекта.**

```ts
let state = reactive({ count: 0 })
state = reactive({ count: 1 }) // ❌ старые подписки смотрят на прежний прокси
state.count = 1                // ✅ мутируйте поля
```

**Computed с побочным эффектом.** Порядок обновлений становится непредсказуемым: геттер может не выполниться (ленивость) или выполниться несколько раз. Симптом — «иногда работает». Лечение — запись в `watch`.

## Пример: диагностика

```vue
<script setup lang="ts">
import { computed, onRenderTracked, onRenderTriggered, ref } from 'vue'

const items = ref<Item[]>([])
const filter = ref('')
const visible = computed(() =>
  items.value.filter(i => i.title.includes(filter.value))
)

onRenderTracked((e) => {
  if (e.type === 'get' && e.key === 'items') console.log('рендер читает items')
})

onRenderTriggered((e) => {
  console.warn('перерисовка из-за', {
    key: e.key,
    type: e.type,
    oldValue: e.oldValue,
    newValue: e.newValue
  })
})
</script>

<template>
  <input v-model="filter" />
  <ul>
    <li v-for="item in visible" :key="item.id">{{ item.title }}</li>
  </ul>
</template>
```

Что искать:

- Перерисовка на каждый символ, хотя список не менялся → `visible` возвращает новый массив. Лечение: мемоизация или стабильные ссылки.
- Перерисовка от `key: 'length'` → нормально, список изменился.
- Перерисовка от неожиданного ключа (`route`, `$attrs`) → лишняя зависимость.

## Отладка без DevTools

```ts
import { effect, isReactive, stop } from 'vue'

console.log('reactive:', isReactive(state))

const seen: number[] = []
const runner = effect(() => seen.push(state.count)) // низкоуровневый API

state.count++
console.log(seen) // [0, 1]

stop(runner)
state.count++
console.log(seen) // [0, 1] — эффект остановлен
```

`effect()` — низкоуровневый API из `@vue/reactivity`; в прикладном коде не используется, но для проверки гипотезы «реактивно ли это вообще» удобен.

## Связанное

- [[Reactivity System]] — какие функции создают реактивность
- [[watch]] и [[watchEffect]] — отладочные опции onTrack/onTrigger
- [[computed]] — отладка пересчётов
- [[markRaw]] — частая причина «объект не реактивен»
- [[Vue DevTools (Standalone & Vite Plugin)]] — панели и профилировщик
