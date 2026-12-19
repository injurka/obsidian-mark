---
type: practice
tags: [vue/practice, vue/reactivity]
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lab 01 — Reactivity: почему UI не обновляется

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), 3.6.0-rc.19 — RC с ядром на alien-signals. Правила track/trigger не изменились, все три бага воспроизводятся и в 3.6.

Лаборатория про самый частый класс багов во Vue: данные изменились, экран — нет. В одном playground три поломки, и каждая — про потерю связи между реактивным значением и эффектом рендера.

## Цель

За минуту отвечать на вопрос «почему компонент не перерисовался»: находить место, где реактивное значение стало обычным, и чинить идиоматично — без `forceUpdate` и `setTimeout`.

## Контекст

Playground — мини-корзина: счётчик (баг A, деструктуризация `reactive`), пагинация (баг B, spread и чтение `offset.value` создали снимки), фильтр по тегам (баг C, `shallowRef` и вложенная мутация). Код в `src/playground/`, поломки помечены `// BUG A/B/C`.

Схема: где рвётся связь «значение → эффект» в каждом случае.

```mermaid
flowchart TD
  A["reactive объект"] -->|"чтение свойства"| T["track: эффект подписан"]
  T --> R["render effect"] --> D["DOM обновлён"]
  A -->|"const { count } = obj"| P["обычная переменная"]
  P -->|"trigger некому ловить"| F["UI заморожен"]
  S["shallowRef"] -->|"tags.push()"| N["мутация без trigger"] --> F
```

## Шаги

### 1. Поднять playground

```bash
bun create vite lab-01-reactivity --template vue-ts && cd lab-01-reactivity && bun add -D vitest @vue/test-utils jsdom
```

В `vite.config.ts` возьмите `defineConfig` из `vitest/config` и добавьте `test: { environment: 'jsdom', globals: true }`.

### 2. Баг A — деструктуризация reactive

```ts
import { reactive } from 'vue'

const cart = reactive({ count: 1, price: 990 })
const { count, price } = cart // ❌ BUG A: здесь числа, а не свойства Proxy
const total = count * price
```

В шаблоне `<p>{{ count }} × {{ price }} = {{ total }}</p>` и кнопка `@click="cart.count++"`: клик меняет `cart.count`, а `count` — константа, снятая один раз, поэтому перерисовывать нечего. Починка — читать через объект и считать через `computed(() => cart.count * cart.price)`; если плоский API обязателен, взять `const { count, price } = toRefs(cart)` и работать с `.value`.

### 3. Баг B — потеря ref в композабле

```ts
// composables/usePagination.ts
import { computed, reactive } from 'vue'

export function usePagination(perPage = 10) {
  const state = reactive({ page: 1, total: 0, perPage })
  const offset = computed(() => (state.page - 1) * state.perPage)
  // ❌ BUG B: spread снял значения, offset прочитан один раз
  return { ...state, offset: offset.value, next: () => { state.page += 1 } }
}
```

После `const { page, offset } = usePagination()` в компоненте лежат числа-снимки: `next()` двигает внутренний `state.page`, а `page` не меняется. Починка — `return { ...toRefs(state), offset, next }`: наружу отдаём refs, а не значения. В Pinia ту же роль играет `storeToRefs(store)`; общее правило — `{ ...reactive }` почти всегда баг.

### 4. Баг C — shallowRef и вложенная мутация

```ts
const filters = shallowRef({ tags: [] as string[], sort: 'new' as 'new' | 'price' })

function toggle(tag: string) {
  filters.value.tags.push(tag) // ❌ BUG C: shallowRef следит только за .value
}
```

Вложенный `push` не вызывает `trigger` — чекбоксы не перерисовываются. Три честных выхода:

```ts
filters.value = { ...filters.value, tags: [...filters.value.tags, tag] } // замена значения
triggerRef(filters) // ручной trigger после мутации
const deepFilters = ref({ tags: [] as string[] }) // глубокая обёртка
```

`shallowRef` оправдан для тяжёлых неизменяемых структур и чужих инстансов; для формы на пять полей он только создаёт баги.

### 5. Зафиксировать регрессию тестом

```ts
import { mount } from '@vue/test-utils'
import CartBadge from './CartBadge.vue'

it('перерисовывает счётчик после клика', async () => {
  const wrapper = mount(CartBadge)
  expect(wrapper.get('[data-testid="count"]').text()).toBe('1')
  await wrapper.get('[data-testid="add"]').trigger('click')
  expect(wrapper.get('[data-testid="count"]').text()).toBe('2')
})
```

На багованной версии тест падает — проверка настоящая.

## Критерии приёмки

- [ ] Все три бага воспроизведены до починки (лог или скриншот).
- [ ] Баг A исправлен без `forceUpdate` и без `setTimeout`.
- [ ] Баг B: `usePagination` возвращает refs, в компоненте нет замороженных чисел.
- [ ] Баг C исправлен одним из трёх способов, выбор объяснён комментарием.
- [ ] `bunx vitest run` (минимум три теста) и `bunx vue-tsc --noEmit` — зелёные.
- [ ] Вслух объяснено, почему каждый баг ломал `track` — без подглядывания в заметку.

## Как проверить

```bash
bunx vitest run && bunx vue-tsc --noEmit
bun run dev
```

Ручной сценарий: Vue DevTools → Components → `CartBadge` → клик «Добавить». На багованной версии `count` в панели растёт, текст на странице — нет; на починенной растут оба. Если перерисовки нет, `onRenderTracked` и `onRenderTriggered` в `setup()` в режиме разработки печатают прочитанные зависимости и причину рендера: пустой лог `trigger` — и есть точка разрыва.

## Вопросы

<details><summary>1. Почему `const { count } = reactive({ count: 0 })` ломает реактивность?</summary>

Деструктуризация читает свойство через геттер Proxy один раз и кладёт результат в обычную переменную. Дальше Vue не знает о её изменениях: подписка живёт на эффекте, который прочитал `count`, а не на переменной.
</details>

<details><summary>2. Чем `ref` отличается от `shallowRef` и когда второй оправдан?</summary>

`ref` глубоко оборачивает объект в Proxy, `shallowRef` хранит значение как есть и триггерит только при замене `.value`. Оправдан для больших неизменяемых данных и внешних инстансов: не проксирует чужие классы и экономит память.
</details>

<details><summary>3. Почему `reactive({ total: computed(getTotal) })` отдаёт число?</summary>

`reactive` разворачивает вложенные refs при чтении свойства — это часть контракта, чтобы шаблон не требовал `.value`. Обратная сторона: `const { total } = obj` даёт снимок числа, связь с `computed` теряется.
</details>

<details><summary>4. Когда `triggerRef` — решение, а когда костыль?</summary>

Решение — при неизбежной вложенной мутации (`Map`/`Set`, императивная библиотека), когда замена значения дороже ре-рендера. Костыль — когда `shallowRef` выбран случайно и `triggerRef` вызывают после каждого `push`.
</details>

<details><summary>5. Что покажет `onRenderTriggered`, если компонент не перерисовывается?</summary>

Хук сообщает об изменении отслеживаемой зависимости. Несколько изменений могут привести к одному рендеру. Чтобы проверить итоговый DOM, дождитесь `nextTick()`. Если в dev-сборке нет события, ищите снимок значения, `shallowRef`, `markRaw` или чтение вне реактивного контекста.
</details>

## Связанное

- [[Reactivity in Depth]] — механика track/trigger.
- [[ref & shallowRef]] — глубина обёртки.
- [[toRef, toRefs, toValue & unref]] — связь при деструктуризации.
- [[customRef & triggerRef]] — ручной трекинг.
- [[Testing Composables]] — тесты реактивности без браузера.
