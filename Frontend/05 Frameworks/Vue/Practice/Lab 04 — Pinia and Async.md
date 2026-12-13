---
type: practice
tags:
  - vue/practice
  - vue/state/pinia
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lab 04 — Pinia and Async
> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Pinia 4.1.0 (ESM-only), `@pinia/testing` 2.0.x. API стора с v3 не менялся.

Стор здесь — не «хранилище данных», а **кэш ответов сервера** с ключом, TTL, инвалидацией и политикой ошибок. Собираем его целиком: дедупликация запросов, optimistic update с откатом, отмена и тесты.

## Цель
- Стор с ключом запроса, TTL и точечной инвалидацией, без дублей при параллельных вызовах.
- Optimistic update, откат которого возвращает ровно предыдущее состояние.
- Отмена устаревших запросов, которая не выглядит для пользователя ошибкой.

## Контекст
Экран «Задачи» с фильтрами `all / open / done`; API — `GET /api/tasks?filter=` и `PATCH /api/tasks/:id`. Повторный вход в течение 60 секунд не должен ходить в сеть, чекбокс обязан переключаться мгновенно, а ошибка сохранения — откатывать его.

Схема: как запрос проходит через кэш и когда уходит в сеть.

```mermaid
flowchart LR
    A["load(filter)"] --> B{"ключ в кэше и TTL жив?"}
    B -- "да" --> C["items из кэша"]
    B -- "нет" --> D["GET /api/tasks"]
    D --> E["запись в кэш и items"]
```
## Шаги
### Шаг 1. Ключ, TTL и дедупликация
```ts
// stores/tasks.ts
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
export interface Task { id: number; title: string; done: boolean }
const TTL = 60_000
export const useTasksStore = defineStore('tasks', () => {
  const items = ref<Task[]>([])
  const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const error = ref<string | null>(null)
  const filter = ref('all')
  const cache = shallowRef(new Map<string, { data: Task[]; at: number }>())
  const inflight = new Map<string, Promise<void>>()
  async function load(next: string, { force, signal }: { force?: boolean; signal?: AbortSignal } = {}) {
    const key = `tasks:${next}`
    filter.value = next
    const hit = cache.value.get(key)
    if (!force && hit && Date.now() - hit.at < TTL) { items.value = hit.data; status.value = 'ready'; return }
    if (inflight.has(key)) return inflight.get(key)          // дедупликация: один запрос на ключ
    status.value = 'loading'; error.value = null
    const job = (async () => {
      try {
        const res = await fetch(`/api/tasks?filter=${encodeURIComponent(next)}`, { signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as Task[]
        cache.value = new Map(cache.value).set(key, { data, at: Date.now() })
        if (key === `tasks:${filter.value}`) { items.value = data; status.value = 'ready' }
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        status.value = 'error'; error.value = 'Не удалось загрузить список'
      } finally { inflight.delete(key) }
    })()
    inflight.set(key, job)
    return job
  }
  return { items, status, error, filter, load }
})
```

`cache` — `shallowRef`: реагирует только замена `Map`, поэтому кэш обновляется единственным способом, присваиванием, и не превращается в тысячи глубоких прокси. Проверка `key === tasks:${filter.value}` обязательна: без неё медленный ответ по старому фильтру перетрёт новый список.

### Шаг 2. Инвалидация и optimistic update
```ts
  function invalidate(prefix: string) {
    const next = new Map(cache.value)
    for (const key of next.keys()) if (key.startsWith(prefix)) next.delete(key)
    cache.value = next
  }

  async function toggle(task: Task) {
    const before = task.done
    task.done = !before                    // 1. сразу показываем результат
    try {
      await api.patch(`/tasks/${task.id}`, { done: task.done })
      invalidate('tasks:')                 // 2. сервер мог пересчитать счётчики
    } catch {
      task.done = before                   // 3. откат к предыдущему значению
      error.value = 'Изменение не сохранено'
    }
  }
```

Сниппет продолжает стор из шага 1: `api.patch` — тонкая обёртка над `fetch`, которая бросает на не-2xx. Инвалидация по префиксу, а не `$reset()`: сброс стирает фильтр и чужие данные, превращая точечное обновление в холодный старт. Список и кэш держат одни и те же объекты, поэтому оптимистичная мутация видна и в кэше — нужна изоляция, кэшируйте `structuredClone(data)`.

### Шаг 3. Отмена и реактивность (`<script setup>` экрана)
```ts
let ac: AbortController | null = null
watch(() => props.filter, (next) => {
  ac?.abort()                              // старый запрос больше не нужен
  ac = new AbortController()
  store.load(next, { signal: ac.signal })
}, { immediate: true })
onScopeDispose(() => ac?.abort())
```

Состояние читаем через `storeToRefs(store)`: деструктуризация самого стора теряет реактивность, действия берутся с инстанса. `AbortError` стор не считает ошибкой, иначе каждое переключение фильтра зажигало бы сообщение.

## Чек-лист приёмки
- [ ] Ключ `tasks:<filter>` у каждого запроса, безымянных ответов в кэше нет.
- [ ] Повторный и параллельный `load()` не дают лишних запросов: работают TTL и дедупликация.
- [ ] Ответ устаревшего фильтра не перезаписывает `items`.
- [ ] `toggle()` откатывает `done` при не-2xx и сетевой ошибке.
- [ ] `AbortError` не переводит стор в `error`.

## Как проверить
```bash
bunx vitest run tests/stores/tasks.spec.ts
bunx vue-tsc --noEmit
```

1. Network: переключите фильтр туда-обратно в течение минуты — второго запроса быть не должно. Throttling `Slow 3G`: чекбокс переключается мгновенно, при ответе 500 возвращается назад.
2. DevTools → Vue → Pinia: в state видны `items`, `status`, `error`, `filter`; кэш и `inflight` наружу не торчат. Performance: смена фильтра на 5 000 элементов без long task длиннее 50 мс.

## Вопросы
### 1. Почему кэш в `shallowRef(new Map())`, а не в `ref({})`?
<details><summary>Ответ</summary>
`ref({})` делает глубоко реактивным каждый объект ответа: прокси на тысячи узлов и лишние зависимости у читателей. В `shallowRef` реагирует только замена `.value`, поэтому кэш обновляется единственным способом — присваиванием новой `Map`. Мутация `set()` без замены не обновит UI, и это правильно: кэш не источник рендера.
</details>

### 2. Чем optimistic update отличается от «спиннер на кнопке»?
<details><summary>Ответ</summary>
Optimistic меняет состояние до ответа сервера и обязан уметь откатиться; спиннер просто блокирует действие. Уместен, когда операция почти всегда успешна и обратима (чекбокс, лайк). Вреден там, где арбитр — сервер (оплата, бронь): пользователь увидит успех, которого не было, а откат после сайд-эффекта уже не отменить.
</details>

### 3. Что сломается без `inflight`-дедупликации?
<details><summary>Ответ</summary>
Два компонента вызовут `load('all')`, уйдут два запроса, и в `items` попадёт ответ того, что вернулся последним, — при разном времени ответа это мигание данных. `Map<string, Promise>` превращает второй вызов в подписку на идущий запрос, а `finally` освобождает ключ для повтора после ошибки.
</details>

### 4. Почему инвалидация по префиксу ключа, а не `$reset()`?
<details><summary>Ответ</summary>
Сброс стирает состояние, не связанное с изменением: фильтр, данные других вкладок, счётчики. Это холодный старт с лишними запросами. Префикс удаляет только записи ресурса, остальные доживают TTL, а решение о перезапросе остаётся за `load()`.
</details>

### 5. Как тестировать TTL и отмену, не замедляя тесты?
<details><summary>Ответ</summary>
`vi.useFakeTimers()` подменяет таймеры и `Date.now()`, поэтому TTL проверяется `vi.advanceTimersByTime(61_000)` без ожидания. Отмена — реальный `AbortController` и стаб `fetch`, отклоняющийся с `DOMException('Aborted', 'AbortError')`; проверяем, что `status` не стал `error`. `fetch` подменяется `vi.stubGlobal`, `afterEach` вызывает `vi.unstubAllGlobals()`.
</details>

## Связанное
- [[Pinia]]
- [[SSR with Pinia]]
- [[Pinia Colada (Official Async State)]]
- [[Testing Pinia Stores]]
- [[Lab 05 — SSR and Hydration]]
