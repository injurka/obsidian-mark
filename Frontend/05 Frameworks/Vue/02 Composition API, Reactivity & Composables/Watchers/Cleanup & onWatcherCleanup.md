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

# Cleanup & onWatcherCleanup

Вотчер запускается повторно, но предыдущий запуск мог оставить «хвост»: таймер, подписку, незавершённый `fetch`. Cleanup-колбэк вызывается перед следующим запуском и при остановке вотчера — это единственное надёжное место для отмены.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `onCleanup` в аргументах — с 3.0, `onWatcherCleanup()` — с 3.5.

## onCleanup в watch

Третий аргумент колбэка `watch` — функция регистрации очистки:

```ts
watch(source, (value, oldValue, onCleanup) => {
  const timer = setTimeout(() => doWork(value), 500)
  // вызовется перед следующим запуском и при stop()
  onCleanup(() => clearTimeout(timer))
})
```

| Событие | Cleanup вызывается |
|---|---|
| Источник изменился, вотчер перезапускается | да, перед новым запуском |
| `stop()` вручную | да |
| Компонент размонтирован (вотчер в scope) | да |
| Вотчер с `once: true` уже сработал | да, при остановке |
| Источник стал `null`/`undefined` (ref) | да, при перезапуске |

У `watchEffect` очистка регистрируется первым аргументом эффекта:

```ts
watchEffect((onCleanup) => {
  const id = setInterval(poll, 1000)
  onCleanup(() => clearInterval(id))
})
```

## onWatcherCleanup() 3.5+

Позволяет зарегистрировать очистку без третьего аргумента — удобно во вложенных вызовах и композаблах, которые не получают `onCleanup` явно:

```ts
import { onWatcherCleanup, watch } from 'vue'

watch(id, (newId) => {
  const controller = new AbortController()
  onWatcherCleanup(() => controller.abort())

  fetch(`/api/items/${newId}`, { signal: controller.signal })
})
```

> [!warning] Только синхронно
> Вызывать **до** первого `await`. После `await` активного вотчера уже нет:
> `onWatcherCleanup() was called when there was no active watcher to associate with.`

```ts
watch(id, async (newId) => {
  // ❌ после await ассоциация потеряна
  await nextTick()
  onWatcherCleanup(() => cleanup())
})

watch(id, async () => {
  // ✅ регистрируем до любых await
  onWatcherCleanup(() => cleanup())
  await nextTick()
})
```

Если очистка нужна после асинхронной операции — третий аргумент `onCleanup` привязан к вотчеру и не подчиняется синхронному ограничению.

## Отмена fetch через AbortController

```ts
import { ref, watch } from 'vue'

const id = ref(1)
const user = ref<User | null>(null)
const error = ref<string | null>(null)

watch(id, async (newId, _old, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())

  try {
    const res = await fetch(`/api/users/${newId}`, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    user.value = await res.json()
    error.value = null
  } catch (e) {
    if ((e as Error).name === 'AbortError') return // отмена — не ошибка
    error.value = (e as Error).message
  }
}, { immediate: true })
```

`AbortError` нужно именно игнорировать: `fetch` бросает его при отмене, и без проверки отмена попадёт в UI как ошибка загрузки. Сигнал отменяет и ожидание заголовков, и чтение тела.

Схема: отмена предыдущего fetch при новом запуске вотчера.

```mermaid
sequenceDiagram
  participant W as watch id
  participant C as Колбэк
  participant F as fetch
  participant U as UI
  W->>C: запуск с id = 1
  C->>C: onCleanup(abort)
  C->>F: fetch /users/1
  W->>C: id = 2, новый запуск
  C->>C: cleanup предыдущего: abort
  F-->>C: AbortError, игнорируем
  C->>F: fetch /users/2
  F-->>C: данные
  C->>U: user.value = данные
```

## Race conditions

Отмена не всегда достаточна: ответ мог прийти и ждать `await res.json()`, или источник — не `fetch`. Надёжный приём — номер запроса:

```ts
let requestId = 0

watch(query, async (q) => {
  const current = ++requestId
  const data = await search(q)

  if (current !== requestId) return // пока ждали, запрос устарел
  results.value = data
})
```

Для API без `signal` — локальный флаг отмены:

```ts
watch(id, async () => {
  let cancelled = false
  onWatcherCleanup(() => { cancelled = true })

  const data = await load(id.value)
  if (!cancelled) results.value = data
})
```

| Приём | Что защищает | Ограничения |
|---|---|---|
| `AbortController` | сеть, чтение тела, таймеры | нужен API с поддержкой `signal` |
| Номер запроса / флаг отмены | применение устаревшего результата | не отменяет работу, только отбрасывает |
| `onCleanup` | таймеры, подписки, слушатели | вызывается при перезапуске/stop |
| `once: true` | повторные запуски | не про отмену |

Обычно комбинируют: `AbortController` для сети + номер запроса для неотменяемых операций.

## Пример: поиск с дебаунсом и отменой

```ts
// composables/useSearch.ts
import { ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

interface Result { id: number; title: string }

export function useSearch(query: MaybeRefOrGetter<string>, delay = 300) {
  const results = ref<Result[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  watch(() => toValue(query), (raw, _old, onCleanup) => {
    const q = raw.trim()

    if (!q) {
      results.value = []
      loading.value = false
      error.value = null
      return
    }

    let controller: AbortController | null = null
    loading.value = true
    error.value = null

    const timer = setTimeout(async () => {
      controller = new AbortController()
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        results.value = await res.json()
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          error.value = (e as Error).message
        }
      } finally {
        loading.value = false
      }
    }, delay)

    // новый ввод: снимаем таймер и рвём уже начатый запрос
    onCleanup(() => {
      clearTimeout(timer)
      controller?.abort()
    })
  }, { immediate: true })

  return { results, loading, error }
}
```

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useSearch } from '@/composables/useSearch'

const term = ref('')
const { results, loading, error } = useSearch(term)
</script>

<template>
  <input v-model="term" />
  <p v-if="loading">Ищем…</p>
  <p v-else-if="error">{{ error }}</p>
  <ul><li v-for="r in results" :key="r.id">{{ r.title }}</li></ul>
</template>
```

Дебаунс живёт в `setTimeout`, отмена — в `onCleanup`: быстрый ввод снимает таймер и рвёт запрос, размонтирование делает то же через scope.

## Связанное

- [[watch]] — сигнатура колбэка и `onCleanup`
- [[watchEffect]] — очистка первым аргументом
- [[Deep & Immediate Watchers]] — debounce на `watch`
- [[Debugging Reactivity]] — почему cleanup не вызвался
- [[Async Composables]] — отмена запросов в композаблах
