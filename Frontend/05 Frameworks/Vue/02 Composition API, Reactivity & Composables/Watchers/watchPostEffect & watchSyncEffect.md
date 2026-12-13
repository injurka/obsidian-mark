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

# watchPostEffect & watchSyncEffect

`watchPostEffect()` и `watchSyncEffect()` — это `watchEffect()` с заранее заданным `flush`. Первый выполняется после обновления DOM, второй — синхронно в момент мутации. Отдельные функции нужны, чтобы не писать объект опций и явно показать намерение.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). Обе функции — стабильные алиасы `watchEffect` с фиксированным `flush`.

## Три режима flush

```ts
type WatchEffectOptions = {
  flush?: 'pre' | 'post' | 'sync' // по умолчанию 'pre'
  onTrack?: (event: DebuggerEvent) => void
  onTrigger?: (event: DebuggerEvent) => void
}
```

| Режим | Когда выполняется | DOM владельца | Батчинг | Алиас |
|---|---|---|---|---|
| `pre` (default) | после обновления родителя, **до** обновления DOM своего компонента | старый | да | — |
| `post` | после того как Vue обновил DOM компонента | новый | да | `watchPostEffect()` |
| `sync` | сразу при каждой мутации зависимости | может быть любой | нет | `watchSyncEffect()` |

```ts
import { watchEffect, watchPostEffect, watchSyncEffect } from 'vue'

watchEffect(fn)                          // flush: 'pre'
watchEffect(fn, { flush: 'post' })       // то же, что watchPostEffect(fn)
watchEffect(fn, { flush: 'sync' })       // то же, что watchSyncEffect(fn)
```

## Порядок относительно рендера

Упрощённая последовательность внутри одного тика:

Схема: три режима `flush` на одной шкале времени — где именно вклинивается колбэк относительно патча DOM.

```mermaid
flowchart TD
  M["мутация зависимости"] --> F{"flush: sync"}
  F -->|"да"| SY["колбэк сразу, в стеке мутации"]
  SY --> SY2["батчинга нет: N мутаций дают N запусков"]
  F -->|"нет, pre или post"| Q["задача в очереди microtask"]
  Q --> PRE["pre: после родителя, до DOM своего компонента"]
  PRE --> STALE["DOM владельца ещё старый"]
  PRE --> PATCH["патч DOM компонента"]
  PATCH --> POST["post: DOM уже обновлён"]
  POST --> TICK["очередь опустела, nextTick резолвится"]
```

1. Изменение реактивного состояния (`count.value++`).
2. Синхронные вотчеры (`flush: 'sync'`) — сразу, ещё в том же стеке вызова.
3. Vue планирует обновление компонентов и `pre`-эффектов в очередь (microtask).
4. Выполняются `pre`-вотчеры родителя, затем обновляется DOM родителя, затем `pre`-вотчеры ребёнка, DOM ребёнка.
5. После патча DOM выполняются `post`-эффекты (и `onUpdated`).
6. `nextTick()` резолвится, когда очередь опустела.

> [!warning] pre — это не «до любого DOM»
> `pre`-колбэк выполняется до обновления **своего** компонента, но после родительского. Если вотчер находится в родителе и читает DOM ребёнка, он увидит состояние до патча обоих. Для гарантированно нового DOM нужен `post`.

## watchPostEffect

```ts
function watchPostEffect(
  effect: (onCleanup: OnCleanup) => void,
  options?: Omit<WatchEffectOptions, 'flush'>
): WatchHandle
```

Гарантирует, что DOM уже обновлён. Типичные задачи: измерение размеров, прокрутка, фокус, позиционирование поповеров, интеграция с библиотеками, которым нужен актуальный DOM.

### Пример: измерение DOM и автоскролл

```vue
<script setup lang="ts">
import { ref, watchPostEffect, useTemplateRef } from 'vue'

const text = ref('')
const textarea = useTemplateRef<HTMLTextAreaElement>('textarea')

// высота textarea по содержимому
watchPostEffect(() => {
  const el = textarea.value
  text.value // читаем, чтобы эффект зависел от текста
  if (!el) return

  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
})
</script>

<template>
  <textarea ref="textarea" v-model="text" rows="1" />
</template>
```

```ts
// автоскролл чата вниз после добавления сообщения
const listEl = useTemplateRef<HTMLDivElement>('list')
const messages = ref<Message[]>([])

watchPostEffect(() => {
  messages.value.length // зависимость
  const el = listEl.value
  if (el) el.scrollTop = el.scrollHeight
})
```

Без `post` измерения будут от предыдущего кадра: `scrollHeight` не успеет учесть новый контент, и скролл «отстанет» на одно сообщение.

> [!tip] ref внутри post-эффекта
> `el` может быть `null`, если элемент скрыт `v-if` или ещё не смонтирован. Всегда проверяйте перед доступом — эффект выполняется и до монтирования (первый запуск), и после размонтирования.

## watchSyncEffect

```ts
function watchSyncEffect(
  effect: (onCleanup: OnCleanup) => void,
  options?: Omit<WatchEffectOptions, 'flush'>
): WatchHandle
```

Выполняется немедленно, в том же стеке, что и мутация. Никакого батчинга: три изменения → три запуска.

Когда действительно нужен:

- **Инвалидация кэша** сразу при изменении ключа, чтобы следующий синхронный читатель не получил устаревшее значение.
- **Синхронизация с внешним стором** (не Vue), который читают синхронно из других мест.
- **Логирование/трейсинг** последовательности изменений в том порядке, в котором они произошли.
- **Отладка**: увидеть, какая именно мутация вызвала эффект, без «схлопывания» нескольких изменений в один вызов.

```ts
const query = ref('')
const cache = new Map<string, Result>()

watchSyncEffect(() => {
  // кэш невалиден ровно с момента смены запроса
  cache.delete(query.value)
})
```

> [!danger] Осторожно
> `sync` ломает батчинг и может выполняться сотни раз за тик. Если внутри несколько записей в реактивное состояние, вы получите промежуточные, несогласованные значения. Возможны и рекурсивные обновления: Vue предупреждает `Maximum recursive updates exceeded`, когда sync-эффект снова меняет свою зависимость.

```ts
// ❌ классическая ловушка: эффект пишет в то, что читает
watchSyncEffect(() => {
  total.value = items.value.length // items читается, total пишется
})
```

## Сравнение

| | `watchPostEffect` | `watchSyncEffect` |
|---|---|---|
| Момент | после патча DOM | сразу при мутации |
| Батчинг | да | нет |
| DOM актуален | да | нет гарантии |
| Риск рекурсии | низкий | высокий |
| Стоимость | средняя | высокая при частых мутациях |
| Типичный кейс | измерения, скролл, фокус, чарты | кэш, внешний стор, отладка |

```ts
// pre: обычная логика, которой DOM не нужен
watchEffect(() => {
  document.title = `${unread.value} новых`
})

// post: нужен DOM
watchPostEffect(() => {
  tooltip.value?.updatePosition()
})

// sync: нужна немедленная инвалидация
watchSyncEffect(() => {
  memo.delete(key.value)
})
```

## Экспериментальная деталь: `watch` тоже принимает flush

`watch` поддерживает те же режимы, алиасы есть только у `watchEffect`-семейства:

```ts
import { watch } from 'vue'

watch(source, cb, { flush: 'post' })
watch(source, cb, { flush: 'sync' })
```

`watchPostEffect`/`watchSyncEffect` — сокращения именно для `watchEffect`, потому что там нет источника и объект опций выглядел бы громоздко.

## Связанное

- [[watchEffect]] — базовая функция и её опции
- [[watch]] — flush у явного вотчера
- [[Deep & Immediate Watchers]] — deep, immediate, once
- [[nextTick()]] — как дождаться того же состояния DOM вручную
- [[Template Refs]] — почему `ref` в post-эффекте может быть `null`
