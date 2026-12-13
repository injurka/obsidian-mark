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

# Deep & Immediate Watchers

Две опции `watch`, которые чаще всего меняют поведение: `deep` — реагировать на вложенные мутации, `immediate` — выполнить колбэк сразу при создании. Обе легко превращают дешёвый вотчер в источник тормозов.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `deep: number` — с 3.5, `once: true` — с 3.4.

Схема: три опции, которые меняют поведение watch — глубина, первый запуск и одноразовость.

```mermaid
flowchart TD
  A["watch(source, cb)"] --> B{"Источник reactive?"}
  B -->|"да"| C["Глубокое слежение неявно"]
  B -->|"нет"| D{"Вложенные мутации?"}
  D -->|"нет"| E["Поверхностно: только замена ссылки"]
  D -->|"да"| F["deep: true или deep: число"]
  F --> G["Обход графа на каждое изменение"]
  C --> H["immediate: true"]
  E --> H
  G --> H
  H --> I["Колбэк сразу, oldValue = undefined"]
  I --> J["once: true"]
  J --> K["После первого изменения подписка снята"]
```

## shallow по умолчанию

`watch` срабатывает, когда изменилась **сама ссылка** на источник. Мутации внутри объекта он не видит:

```ts
const state = ref({ count: 0 })

watch(state, () => {
  // ❌ state.value.count++ — не сработает
  // ✅ state.value = { count: 1 } — сработает
})
```

## deep: true

Vue обходит все вложенные свойства и подписывается на каждое чтение:

```ts
const state = ref({ filters: { q: '', tags: [] as string[] }, page: 1 })

watch(state, () => {
  // сработает на q, tags, page
}, { deep: true })
```

> [!warning] newValue === oldValue
> При вложенной мутации `newValue` и `oldValue` — один объект. Снимка нет: нужна история — копируйте сами (`structuredClone`, `toRaw` + клон).

## deep на reactive — неявно

Если передать сам `reactive`-объект, Vue создаст глубокий вотчер автоматически:

```ts
const obj = reactive({ nested: { count: 0 } })

watch(obj, () => {
  // сработает на obj.nested.count++; newValue === oldValue
})
```

| Источник | Глубина по умолчанию |
|---|---|
| `watch(reactiveObj, cb)` | глубокая (неявно) |
| `watch(refObj, cb)` | поверхностная |
| `watch(() => state.obj, cb)` | поверхностная: только замена ссылки |
| `watch(() => state.obj.field, cb)` | зависит от прочитанного в геттере |

```ts
// ❌ getter возвращает объект: сработает только при замене state.someObject
watch(() => state.someObject, () => {})

// ✅ так сработает и на вложенные мутации
watch(() => state.someObject, () => {}, { deep: true })
```

## deep: число (3.5+)

```ts
const tree = ref({ level1: { level2: { level3: { value: 1 } } } })

// следим только за первым уровнем вложенности
watch(tree, () => {}, { deep: 1 })

// level1.level2.value = 2 — не сработает
// level1.level2 = {...}    — сработает
```

`deep: 1` или `deep: 2` обычно достаточно для форм и фильтров.

## Почему глубокое слежение дорого

При первом запуске Vue рекурсивно обходит объект, чтобы собрать зависимости; при каждом изменении обход повторяется (граф мог измениться).

- **O(n) на каждое изменение**, где n — все свойства поддерева, а не только изменённые.
- Dep-множества на каждое свойство каждого объекта.
- `Map`/`Set` обходятся целиком, включая значения.

```ts
// 10 000 элементов по 5 полей → ~50 000 подписок
watch(bigList, () => {}, { deep: true })
```

| Вместо `deep: true` | Когда подходит |
|---|---|
| `watch(() => obj.field, cb)` | нужны конкретные поля |
| `watch(() => obj.items.length, cb)` | важен только размер |
| `shallowRef` + замена `.value` | данные меняются иммутабельно |
| `computed` + `watch` по нему | нужно производное значение |
| `deep: 1` / `deep: 2` | ограниченная вложенность (3.5+) |
| `watchDebounced` / `watchThrottled` (VueUse) | глубокий обход неизбежен, но можно сократить частоту |

## immediate

По умолчанию `watch` ленивый. `immediate: true` запускает колбэк при создании, `oldValue` будет `undefined`.

```ts
watch(
  userId,
  async (id) => { user.value = await fetchUser(id) },
  { immediate: true } // загрузка сразу, не дожидаясь смены id
)
```

Уместно: первичная загрузка по параметру, синхронизация с API, валидация на старте. Не надо: если эффект нужен только на изменение (аналитика, тост) — получите лишнее событие. Для «сразу и потом» часто чище `watchEffect`, который всегда выполняет эффект немедленно.

## flush

`flush: 'pre' | 'post' | 'sync'` — момент вызова относительно рендера, по умолчанию `pre`. Подробно — [[watchPostEffect & watchSyncEffect]].

## once (3.4+)

Колбэк выполнится один раз при первом изменении, затем вотчер остановится:

```ts
watch(isReady, () => {
  initThirdPartyWidget()
}, { once: true })
```

Дешевле ручного флага и гарантирует снятие подписки. Для «один раз при монтировании» проще `onMounted`.

## Пример: debounce

```vue
<script setup lang="ts">
import { ref, watch } from 'vue'

const query = ref('')
const results = ref<string[]>([])
const loading = ref(false)

watch(query, (q, _old, onCleanup) => {
  if (!q.trim()) {
    results.value = []
    return
  }

  loading.value = true
  const timer = setTimeout(async () => {
    results.value = await searchApi(q)
    loading.value = false
  }, 300)

  // отменяем предыдущий таймер при новом вводе и при stop()
  onCleanup(() => {
    clearTimeout(timer)
    loading.value = false
  })
})
</script>

<template>
  <input v-model="query" placeholder="Поиск" />
  <p v-if="loading">Ищем…</p>
</template>
```

Троттлинг — тот же приём с пропуском вызовов:

```ts
let lastRun = 0
const THROTTLE_MS = 200

watch(scrollY, (y) => {
  const now = Date.now()
  if (now - lastRun < THROTTLE_MS) return
  lastRun = now
  updateHeader(y)
}, { flush: 'post' })
```

Готовые версии — `watchDebounced`, `watchThrottled`, `watchDeep` из VueUse: те же аргументы, что у `watch`, плюс управление таймерами.

> [!tip] Дебаунс не отменяет запрос
> Таймер откладывает старт, но уже начатый `fetch` продолжит работать. Для отмены нужен `AbortController` в `onCleanup` — см. [[Cleanup & onWatcherCleanup]].

## Сравнение с watchEffect

| | `watch(source, cb)` | `watchEffect(fn)` |
|---|---|---|
| Зависимости | явные | автоматические |
| Старт | лениво, если не `immediate` | сразу |
| oldValue | да | нет |
| Глубина для `reactive` | глубокая | зависит от чтения |
| Отмена | `onCleanup` | `onCleanup` |
| Когда выбирать | контроль над источником, старое значение | эффект и есть использование состояния |

```ts
watch(() => props.id, load)   // явно сказано, что отслеживаем
watchEffect(() => load(props.id)) // сам найдёт props.id
```

Если эффект читает больше одного источника или источник неочевиден — `watch` с геттером читается лучше.

## Связанное

- [[watch]] — базовая сигнатура и опции
- [[watchEffect]] — автоматический трекинг зависимостей
- [[watchPostEffect & watchSyncEffect]] — режимы flush
- [[Cleanup & onWatcherCleanup]] — отмена побочных эффектов
- [[Debugging Reactivity]] — почему вотчер не срабатывает
