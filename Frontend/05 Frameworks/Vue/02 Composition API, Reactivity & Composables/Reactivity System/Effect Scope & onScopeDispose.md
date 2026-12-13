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

# Effect Scope & onScopeDispose

`effectScope()` — контейнер для реактивных эффектов (`watch`, `watchEffect`, `computed`): создать группой, погасить одной командой. `onScopeDispose()` регистрирует колбэк на остановку scope. Вместе решают главную проблему композаблов: эффекты, созданные вне компонента, никто не остановит.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). `effectScope` — с 3.2, `failSilently` у `onScopeDispose` — с 3.5.

## effectScope()

```ts
function effectScope(detached?: boolean): EffectScope

interface EffectScope {
  run<T>(fn: () => T): T | undefined // undefined, если scope остановлен
  stop(): void
}
```

```ts
import { computed, effectScope, ref, watch, watchEffect } from 'vue'

const counter = ref(0)
const scope = effectScope()

scope.run(() => {
  const doubled = computed(() => counter.value * 2)
  watch(doubled, v => console.log('doubled', v))
  watchEffect(() => console.log('count', doubled.value))
})

counter.value++ // сработают оба эффекта
scope.stop()    // оба остановлены
counter.value++ // тишина
```

- В scope попадают эффекты, созданные **синхронно** внутри `run()`. Код после `await` выполнится уже без активного scope.
- `run()` возвращает результат функции; если scope остановлен — `undefined` и функция не вызывается.
- `stop()` идемпотентен, вложенные scope останавливаются вместе с родительским.
- `computed` тоже регистрируется в scope и освобождается при остановке.

### detached

```ts
const parent = effectScope()
parent.run(() => {
  const child = effectScope(true) // не попадёт в parent
  child.run(() => watchEffect(() => {}))
})
parent.stop() // child продолжает работать
```

Независимый scope не привязывается к текущему активному и не останавливается вместе с ним. Нужен для долгоживущих подписок внутри компонента, но требует ручного `stop()` — иначе это готовый утёк.

Схема: жизненный цикл scope — что попадает внутрь и что происходит при stop().

```mermaid
flowchart TD
  S["effectScope()"] --> R["scope.run(fn)"]
  R --> E1["watch и watchEffect"]
  R --> E2["computed"]
  R --> E3["onScopeDispose(cb)"]
  E1 --> A["Активны, пока scope жив"]
  E2 --> A
  E3 --> A
  A --> STOP["scope.stop()"]
  STOP --> D1["watch и watchEffect остановлены"]
  STOP --> D2["computed освобождён"]
  STOP --> D3["onScopeDispose-колбэки вызваны"]
  DET["effectScope(true)"] --> IND["Независимый scope: нужен ручной stop()"]
```

## getCurrentScope()

```ts
import { effectScope, getCurrentScope } from 'vue'

getCurrentScope() // undefined вне компонента и вне run()
const scope = effectScope()
scope.run(() => getCurrentScope() === scope) // true
```

## onScopeDispose()

```ts
function onScopeDispose(fn: () => void, failSilently?: boolean): void
```

Регистрирует колбэк на текущем активном scope — «`onUnmounted` для композаблов». Каждый `setup()` выполняется в собственном scope, поэтому один код работает и в компоненте, и в standalone-композабле.

```ts
import { onScopeDispose } from 'vue'

export function useInterval(callback: () => void, ms = 1000) {
  const id = setInterval(callback, ms)
  onScopeDispose(() => clearInterval(id))
}
```

Без активного scope Vue предупреждает: `onScopeDispose() is called when there is no active effect scope`. С 3.5 второй аргумент `failSilently: true` подавляет warning — когда композабл сознательно может вызываться вне scope.

## Почему композаблы вне компонента текут

Внутри `setup()` scope активен: всё созданное синхронно остановится при размонтировании. За пределами синхронного `setup()` scope теряется.

```ts
// composables/usePolling.ts
export function usePolling(url: string) {
  const data = ref(null)
  // ❌ вне setup эффект никто не остановит
  watchEffect(async () => {
    data.value = await fetch(url).then(r => r.json())
  })
  return { data }
}

setTimeout(() => usePolling('/api/status'), 0) // утёк
```

| Сценарий | Почему scope не активен |
|---|---|
| Вызов композабла на верхнем уровне модуля | нет компонента |
| Вызов в `setTimeout`, `Promise.then`, обработчике | асинхронный контекст, `setup()` завершён |
| Композабл в плагине или сервисе | scope не создан |
| `watch` в модульном singleton-сторе | живёт вечно без ручной остановки |
| `watch` в `onMounted(async () => ...)` после `await` | контекст компонента потерян |

```ts
onMounted(async () => {
  await nextTick()
  // ❌ эффект вне scope: после размонтирования останется жить
  watch(source, handler)
})
```

## Пример: композабл со своим scope

```ts
// composables/useMouseTracker.ts
import { effectScope, onScopeDispose, ref, watch, type EffectScope } from 'vue'

export function useMouseTracker(enabled = true) {
  const position = ref({ x: 0, y: 0 })
  const moves = ref(0)
  const scope: EffectScope = effectScope(true)

  function onMove(e: MouseEvent) {
    position.value = { x: e.clientX, y: e.clientY }
    moves.value++
  }

  scope.run(() => {
    if (enabled) window.addEventListener('mousemove', onMove)
    watch(position, () => { /* например, троттлинг логирования */ })
  })

  function stop() {
    window.removeEventListener('mousemove', onMove)
    scope.stop()
  }

  // в компоненте остановится вместе с ним; вне компонента — вручную
  onScopeDispose(stop, true)
  return { position, moves, stop }
}
```

`detached: true` здесь — чтобы scope не остановился дважды (родительским scope и вручную). Без `detached` `onScopeDispose(stop)` был бы избыточен: вложенный scope остановится сам.

## Интеграция с Pinia и VueUse

**Pinia.** Стор создаётся в собственном effect scope: setup-стор выполняется через `scope.run()`, поэтому `watch`/`computed` внутри стора привязаны к стору, а не к компоненту. `store.$dispose()` останавливает scope — важно в HMR и тестах.

```ts
export const useCartStore = defineStore('cart', () => {
  const items = ref<Item[]>([])
  const total = computed(() => items.value.reduce((s, i) => s + i.price, 0))

  // живёт столько же, сколько стор
  watch(items, () => localStorage.setItem('cart', JSON.stringify(items.value)))
  return { items, total }
})
```

**VueUse.** Композаблы рассчитаны на вызов в `setup()` и вешают очистку через `onScopeDispose`. Для безопасного вызова вне компонента есть `tryOnScopeDispose(fn)` из `@vueuse/shared`: не падает и не предупреждает, если scope нет.

```ts
import { tryOnScopeDispose } from '@vueuse/shared'

export function useDocumentTitle() {
  tryOnScopeDispose(() => { document.title = 'по умолчанию' })
}
```

**Плагины.** Глобальные эффекты держите в одном корневом scope и останавливайте в `app.onUnmount()` (3.5+), иначе подписка переживёт приложение.

## Отладка

1. **Логируйте жизненный цикл scope:**

```ts
const scope = effectScope()
scope.run(() => {
  console.log('scope запущен', !!getCurrentScope())
  onScopeDispose(() => console.log('scope остановлен'))
})
```

2. **Ищите вотчеры без scope** — обёртка предупредит со стеком:

```ts
import { getCurrentScope, watch } from 'vue'

export function safeWatch(...args: Parameters<typeof watch>) {
  if (!getCurrentScope()) console.warn('watch вне scope', new Error().stack)
  return watch(...args)
}
```

3. **Проверяйте `detached: true`** — каждый такой scope требует ручного `stop()` и не виден в DevTools как компонент.

4. **Тесты.** Размонтируйте компонент или остановите scope и проверьте, что эффекты молчат: счётчик вызовов `vi.fn()` после `scope.stop()` не должен расти.

## Практика

**Упражнение.** Остановить утечку композабла, вызванного вне `setup()`, и доказать остановку тестом — 30–40 минут.

1. Напишите `usePolling(url)`: `watchEffect` с `fetch` и `setInterval` внутри. Вызовите его из `setTimeout` в тесте и убедитесь, что после «размонтирования» таймер продолжает тикать.
2. Оберните эффекты в `effectScope(true)`, добавьте `stop()` (снимает таймер и вызывает `scope.stop()`), зарегистрируйте `onScopeDispose(stop, true)` — второй аргумент гасит предупреждение при standalone-вызове.
3. Напишите два теста: вызов внутри `effectScope()` с последующим `stop()` и вызов внутри `mount()` с `unmount()`. В обоих счётчик `vi.fn()` после остановки не должен расти.
4. Проверьте `getCurrentScope()`: `undefined` на верхнем уровне модуля, `=== scope` внутри `scope.run()`, `undefined` после `await` внутри `run()`.

**Критерий готовности:**
- После `scope.stop()` вызовы эффекта и колбэка интервала прекращаются — счётчик не растёт.
- `scope.run()` после `stop()` возвращает `undefined` и не выполняет переданную функцию.

**Вопросы для самопроверки.**
1. Что попадает в `effectScope` и что делает `stop()`?
   <details><summary>Ответ</summary>Эффекты, созданные синхронно внутри `run()`: `watch`, `watchEffect`, `computed` и колбэки `onScopeDispose`. `stop()` останавливает их все, включая вложенные scope; повторный вызов безопасен.</details>
2. Почему код после `await` внутри `scope.run()` уже не попадает в scope?
   <details><summary>Ответ</summary>Активный scope хранится в синхронном контексте выполнения. После `await` продолжение выполняется в новой микротаске, когда `run()` уже вернул управление и активный scope снят.</details>
3. Зачем нужен `effectScope(true)` и чем он опасен?
   <details><summary>Ответ</summary>Detached scope не привязывается к родительскому и не останавливается вместе с ним — это нужно для долгоживущих подписок внутри компонента. Опасность в том, что `stop()` придётся вызывать вручную, иначе получится утечка.</details>

## Связанное

- [[Reactivity System]] — индекс функций реактивности
- [[watch]] и [[watchEffect]] — эффекты, попадающие в scope
- [[computed]] — тоже регистрируется в scope
- [[Rules for Composables]] — как писать композаблы без утечек
- [[Testing Composables]] — проверка остановки эффектов
