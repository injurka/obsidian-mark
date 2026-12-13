---
type: note
tags:
  - vue/reactivity
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# nextTick()

`nextTick()` — способ дождаться, пока Vue применит накопленные изменения к DOM. Мутация `ref` не трогает DOM сразу: обновления буферизуются до конца текущего тика, чтобы каждый компонент перерисовался один раз, сколько бы изменений вы ни сделали. `await nextTick()` — точка, после которой DOM уже соответствует состоянию.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). `nextTick()` — глобальный API с Vue 3.0, `$nextTick()` — версия, привязанная к инстансу; `useTemplateRef()` для доступа к узлу — с 3.5.

## Очередь микрозадач

```ts
function nextTick(callback?: () => void): Promise<void>
```

Внутри планировщика Vue держит очередь заданий (`queue`) и промис текущего flush. `nextTick()` возвращает этот промис, а если очередь пуста — уже разрешённый промис. Поэтому:

- несколько `nextTick()` в одном тике ждут одно и то же обновление;
- `nextTick()` до изменения состояния резолвится сразу (или на ближайшем pending flush);
- flush выполняется в микрозадаче (`Promise.then`), то есть **до** макрозадач и до следующей отрисовки кадра.

```ts
const count = ref(0)
const el = useTemplateRef<HTMLButtonElement>('counter')

count.value++ // DOM ещё старый
count.value++
count.value++ // три изменения — одна перерисовка

el.value!.textContent // '0'
await nextTick()
el.value!.textContent // '3'
```

Схема: порядок «мутация → flush → DOM → резолв nextTick» во времени.

```mermaid
sequenceDiagram
    participant C as Компонент
    participant R as ref
    participant S as Планировщик
    participant D as DOM
    C->>R: count.value++
    R->>S: trigger, задание в очереди
    C->>D: чтение DOM
    D-->>C: старое значение
    C->>S: await nextTick()
    Note over S: микрозадача<br/>flush pre, patch, flush post
    S->>D: обновление узлов
    S-->>C: промис resolved
    C->>D: чтение DOM
    D-->>C: новое значение
```

## Зачем он нужен

Три практических случая, где без него получаются «неправильные» значения:

1. **Измерение после вставки.** Высота, ширина, `scrollHeight` зависят от уже отрисованного DOM.
2. **Фокус и выделение.** Элемент, появившийся по `v-if`, не существует до flush.
3. **Скролл.** Прокрутить к последнему элементу можно только когда он в DOM.

## `await` или callback

```ts
// ✅ await: ошибки ловятся try/catch, читается линейно
async function save() {
  isSaved.value = true
  await nextTick()
  statusEl.value?.focus()
}

// ⚠️ callback: не блокирует, ошибки уходят в промис и становятся unhandled rejection
nextTick(() => {
  statusEl.value?.focus()
})
```

Обе формы ждут один и тот же flush. Разница в обработке ошибок и в том, что `await` позволяет продолжить код после обновления DOM; callback-форма полезна, когда продолжение не нужно, а нужен только побочный эффект.

В Options API есть `this.$nextTick(callback)` — единственное отличие в том, что `this` внутри колбэка привязан к инстансу.

## Связь с `flush: 'pre'` и `flush: 'post'`

Вотчеры и хуки — такие же задания планировщика, поэтому у них есть порядок относительно рендера.

| Момент | Что выполняется |
|---|---|
| синхронно | мутации состояния, вотчеры с `flush: 'sync'` |
| flush pre (микрозадача) | `watch`/`watchEffect` по умолчанию, `beforeUpdate` |
| patch | перерисовка «грязных» компонентов, обновление DOM |
| flush post | `flush: 'post'`, `watchPostEffect`, `onUpdated`, обновление template refs |
| резолв `nextTick()` | после завершения всей очереди, включая post |

Отсюда практическое правило: если нужен DOM текущего компонента сразу после его обновления — `flush: 'post'`; если нужен DOM **после** того, как отработали все post-хуки и вложенные компоненты — `await nextTick()`. `onUpdated` не заменяет `nextTick` для конкретного изменения: он срабатывает на любой рендер (см. [[watchPostEffect & watchSyncEffect]]).

## Примеры

### Измерение DOM

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'

const listEl = useTemplateRef<HTMLUListElement>('list')
const items = ref<string[]>([])
const isOverflowing = ref(false)

async function addItem(item: string) {
  items.value.push(item)
  await nextTick() // список уже отрисован
  const el = listEl.value
  if (!el) return
  isOverflowing.value = el.scrollHeight > el.clientHeight
}
</script>

<template>
  <ul ref="list" class="list">
    <li v-for="item in items" :key="item">{{ item }}</li>
  </ul>
</template>
```

### Фокус после `v-if`

```ts
const inputEl = useTemplateRef<HTMLInputElement>('input')
const isEditing = ref(false)

async function startEdit() {
  isEditing.value = true
  await nextTick() // v-if успел создать input
  inputEl.value?.focus()
}
```

Без `await` `inputEl.value` будет `null`: шаблонный ref заполняется в post-фазе рендера.

### Скролл к последнему сообщению

```ts
const logEl = useTemplateRef<HTMLDivElement>('log')
const messages = ref<string[]>([])

async function append(message: string) {
  messages.value.push(message)
  await nextTick()
  const el = logEl.value
  if (el) el.scrollTop = el.scrollHeight
}
```

## SSR-нюанс

На сервере DOM не обновляется: `renderToString` строит строку, а не патчит узлы. `nextTick()` там резолвится как обычная микрозадача, но пользы не даёт — читать нечего.

```ts
// ❌ на сервере document отсутствует
await nextTick()
console.log(document.querySelector('.x')) // ReferenceError при SSR

// ✅ работа с DOM — только после монтирования
onMounted(async () => {
  await nextTick()
  measure()
})
```

Второй нюанс: `onMounted` на сервере не вызывается, поэтому весь блок безопасен. Если код с `nextTick` живёт в общем композабле, оборачивайте DOM-часть в `onMounted` или проверяйте `typeof document !== 'undefined'`.

## Когда `nextTick` не нужен

- Чтение состояния (ref/computed) — оно всегда актуально, DOM здесь ни при чём.
- Реакция на изменение пропсов — используйте `watch`.
- Ожидание сети — это `await` самого запроса, а не тик Vue.
- Синхронные вычисления в обработчике — DOM ещё не нужен.

## Связанное

- [[watchPostEffect & watchSyncEffect]] — три режима `flush` и порядок относительно рендера.
- [[Template Refs]] — когда шаблонный ref становится доступен.
- [[useTemplateRef]] — типизированный доступ к узлу (3.5+).
- [[Virtual DOM, Compiler & Scheduler]] — очередь заданий и батчинг обновлений.
- [[Async Composables]] — асинхронные состояния, где `nextTick` встречается чаще всего.
