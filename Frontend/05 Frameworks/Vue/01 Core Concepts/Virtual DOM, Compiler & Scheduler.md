---
type: note
tags:
  - vue/core
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Virtual DOM, компилятор и планировщик

Три механизма, которые вместе объясняют, как изменение `ref` превращается в пиксели: **компилятор** превращает шаблон в render-функцию с подсказками, **Virtual DOM** описывает желаемое дерево обычными объектами, **планировщик** собирает обновления в микрозадачу и применяет их один раз. Без этой связки Vue кажется магией; с ней — предсказуемой машиной.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode и новое ядро реактивности).

## VNode

VNode (virtual node) — plain-объект, описывающий узел UI. Никакого DOM он не содержит.

```ts
interface VNode {
  __v_isVNode: true
  type: VNodeTypes          // 'div' | Component | Fragment | Text | Comment | Teleport | Suspense
  props: Record<string, unknown> | null
  children: VNodeNormalizedChildren
  key: string | number | symbol | null
  shapeFlag: number         // битовая маска: ELEMENT, COMPONENT, TEXT_CHILDREN, ARRAY_CHILDREN...
  patchFlag: number         // подсказка от компилятора (только для скомпилированных шаблонов)
  dynamicChildren: VNode[] | null // «блок»: только динамические потомки
  el: Node | null           // ссылка на реальный DOM-узел после mount
  component: ComponentInternalInstance | null
}
```

Ключевые поля:

- **`type`** — что создавать: тег, компонент, фрагмент, текстовый узел.
- **`key`** — идентичность для keyed-diff.
- **`shapeFlag`** — битовая маска типа и формы children, чтобы не делать `Array.isArray` на каждом шаге.
- **`patchFlag`** — что именно изменилось в этом узле; выставляется компилятором.
- **`el`** — мост в реальный DOM, заполняется рендерером.

## Зачем нужен Virtual DOM

VDOM — не «быстрее DOM». Он даёт три вещи, которых нет у прямых манипуляций:

1. **Декларативность.** Вы описываете состояние UI, а не последовательность `appendChild`/`removeChild`.
2. **Абстракция рендерера.** Одно дерево VNode можно отрендерить в DOM, в строку (SSR), в нативный canvas/терминал через `createRenderer`.
3. **Композиция.** Компонент — это функция от состояния к VNode; вложенность, слоты и пропсы не требуют ручного управления узлами.

Цена — память на VNode и работа diff-алгоритма. Именно эту цену Vue снижает компилятором.

## Compiler-informed VDOM

Компилятор Vue знает шаблон статически и оставляет в сгенерированном коде подсказки, которых нет у «чистого» VDOM (как в React).

Схема: что именно оставляет компилятор в сгенерированном коде и как эти подсказки использует рендерер.

```mermaid
flowchart TD
  T["Шаблон: статический текст и динамические привязки"] --> P["parse: дерево AST"]
  P --> TR["transform: static hoisting статических поддеревьев"]
  TR --> PF["Разметка динамики: patchFlag на каждом узле"]
  PF --> BL["Формирование блоков и dynamicChildren"]
  BL --> G["codegen: render-функция"]
  G --> RV["Вызов render(): VNode с подсказками"]
  RV --> PT["patch: только помеченные узлы, статика пропущена"]
```

### Static hoisting

Статические поддеревья выносятся в константы и переиспользуются между рендерами:

```js
// шаблон: <div><p>static</p><p>{{ msg }}</p></div>
const _hoisted_1 = createElementVNode('p', null, 'static', -1 /* CACHED */)

function render(_ctx) {
  return createElementVNode('div', null, [
    _hoisted_1,
    createElementVNode('p', null, toDisplayString(_ctx.msg), 1 /* TEXT */),
  ])
}
```

### Patch flags

Числовой флаг говорит рендереру, что проверять, не обходя props целиком:

| Флаг | Значение |
|---|---|
| `1` | `TEXT` — изменился текст |
| `2` | `CLASS` — изменился class |
| `4` | `STYLE` — изменился style |
| `8` | `PROPS` — динамические props |
| `16` | `FULL_PROPS` — набор ключей может меняться |
| `32` | `NEED_HYDRATION` |
| `64` / `128` / `256` | `STABLE_FRAGMENT` / `KEYED_FRAGMENT` / `UNKEYED_FRAGMENT` |
| `512` | `NEED_PATCH` (ref/директивы) |
| `1024` | `DYNAMIC_SLOTS` |

### Block tree

Блок — узел, который собирает всех динамических потомков в плоский массив `dynamicChildren`, не заходя в статические поддеревья. При обновлении рендерер идёт не по всему дереву, а по `dynamicChildren` блока — отсюда «compiler-informed»: runtime доверяет структуре, которую построил компилятор.

`v-if`/`v-for` создают вложенные блоки: их содержимое меняется непредсказуемо, поэтому у каждого своя область. `v-once` кеширует поддерево навсегда, `v-memo` пропускает блок, если зависимости не изменились.

> [!tip] Флаги и блоки — причина, по которой «оптимизировать» шаблон вручную почти не нужно. Проблемы начинаются там, где компилятор бессилен: тяжёлые вычисления в выражениях, нестабильные props, огромные списки без виртуализации.

## Конвейер рендера

```text
template ──compile──▶ render() ──mount──▶ DOM
                          ▲                │
                          │                │
                 reactive dep change       │
                          │                │
                     scheduler ────patch────┘
```

1. **Compile.** Шаблон компилируется в render-функцию (на сборке — `@vue/compiler-sfc`, в браузере — runtime-компилятор).
2. **Mount.** Рендерер вызывает render-функцию, получает дерево VNode, создаёт DOM-узлы. Вызов обёрнут в **render effect** — реактивный эффект, который подписывается на все прочитанные зависимости.
3. **Patch.** Изменение зависимости помечает эффект грязным и ставит job компонента в очередь. Планировщик вызывает render заново, получает новый VNode-корень и сравнивает его со старым (`patch`): обновляет текст, атрибуты, children, переставляет keyed-узлы, монтирует/удаляет компоненты.

## Планировщик и микрозадача

Обновления **не применяются синхронно**. `queueJob` складывает job компонента в очередь, дедуплицирует по `uid` и планирует сброс через микрозадачу:

```ts
// упрощённо
const queue: SchedulerJob[] = []
let isFlushPending = false

function queueJob(job: SchedulerJob) {
  if (!queue.includes(job)) {
    queue.push(job)
    queueFlush()
  }
}

function queueFlush() {
  if (isFlushPending) return
  isFlushPending = true
  currentFlushPromise = Promise.resolve().then(flushJobs) // микрозадача
}
```

Сортировка очереди по `id` гарантирует, что родитель обновится раньше ребёнка (id растёт при создании компонента). Несколько синхронных изменений `count++` трижды подряд дадут **одно** обновление DOM.

### pre / post / sync

| Очередь | Когда | Кто попадает |
|---|---|---|
| pre | До обновления компонента | `watch(..., { flush: 'pre' })` (по умолчанию) |
| render | Обновление компонентов | render effects |
| post | После обновления DOM | `watchPostEffect`, `onUpdated`, директивы с `updated` |
| sync | Немедленно, без очереди | `watch(..., { flush: 'sync' })`, `watchSyncEffect` |

`sync` — исключение: он ломает батчинг и может вызвать каскад обновлений. Используйте только для вещей вроде инвалидации кеша, где важна каждая промежуточная запись.

### nextTick

`nextTick()` возвращает промис, который резолвится после сброса текущей очереди. Это способ дождаться DOM после изменения состояния:

```vue
<script setup lang="ts">
import { ref, nextTick } from 'vue'

const listEl = ref<HTMLUListElement | null>(null)
const items = ref<string[]>([])

async function add() {
  items.value.push(`item-${items.value.length}`)
  await nextTick()
  // DOM уже обновлён
  listEl.value?.lastElementChild?.scrollIntoView({ block: 'nearest' })
}
</script>
```

В Options API — `this.$nextTick()`, в watch с `flush: 'post'` — колбэк уже после DOM, `nextTick` не нужен.

Схема: путь от изменения `count` до `nextTick` — где обновления схлопываются и когда DOM уже обновлён.

```mermaid
sequenceDiagram
  participant K as Компонент
  participant R as Реактивность
  participant Q as Планировщик
  participant D as DOM
  K->>R: count.value = 1
  R->>Q: trigger и job в очередь
  Q->>Q: дедупликация по uid, сортировка по id
  Q->>K: render effect в микрозадаче
  K->>K: render возвращает новый VNode
  K->>D: patch старого дерева
  Q-->>K: nextTick резолвится после flush
```

### Защита от рекурсивных обновлений

Если эффект в процессе обновления снова меняет свою же зависимость, планировщик считает это ошибкой и после **100** вложенных обновлений выбрасывает `Maximum recursive updates exceeded`. Это защита от бесконечного цикла вида:

```ts
// ❌ каждое обновление меняет то, что его же триггерит
watchEffect(() => {
  count.value++
})
```

В компоненте то же самое выглядит как `computed` с побочным эффектом или watcher, который пишет в свой источник. Правильное лечение — разорвать цикл: вычислять значение в `computed`, а запись делать по событию пользователя.

## Связь реактивности и рендера

- Каждый компонент имеет один **render effect**. При монтировании он читает реактивные значения и подписывается на них.
- Изменение зависимости вызывает `trigger` → эффект помечается грязным → job компонента попадает в очередь.
- Если изменились props от родителя, дочерний компонент обновляется не «сам по себе», а потому что родитель перерендерился и передал новые значения; `shouldUpdateComponent` может пропустить обновление, если props и children не изменились.
- `computed` — ленивый эффект: он пересчитывается при чтении и только если зависимости помечены грязными.
- Разрыв подписки происходит при unmount: эффекты скоупа компонента останавливаются, и утечки не будет.

Именно поэтому «лишние ререндеры» в Vue — это обычно не проблема VDOM, а нестабильные props (новый объект/массив на каждом рендере), тяжёлые выражения в шаблоне или отсутствие `key`/`v-memo` в больших списках.

> [!info] Что меняет 3.6 (RC, не для продакшена)
> - **Vapor Mode.** Компилятор генерирует прямые DOM-операции и реактивные биндинги без VNode и без diff. Включается `<script setup vapor>`, приложение — `createVaporApp()`; для встраивания в VDOM-приложение есть `vaporInteropPlugin`. Vapor-компоненты не поддерживают Options API, `globalProperties` и `getCurrentInstance()`.
> - **Новое ядро реактивности на alien-signals.** Переписаны `effect`/`computed`/`watch` с push-pull моделью; заявлены меньший оверхед и лучшая работа с глубокими графами. Публичный API (`ref`, `computed`, `watch`) не меняется, но внутренние структуры (Subscriber, линкованные списки) другие.
> - Обе вещи на 13.12.2026 — **RC**, миграцию существующих компонентов официально не рекомендуют.

## Связанное

[[Rendering Mechanism]] · [[Reactivity vs Virtual DOM Lifecycle]] · [[VNodes & Template Compilation]] · [[Compiler Optimizations & Static Hoisting]] · [[nextTick()]] · [[Vapor Mode (No Virtual DOM)]]


Вариант с выносом VNode выше иллюстрирует идею повторного использования. Точный вывод Vue 3.5.47 с разделением объекта атрибутов и кэша экземпляра приведён в [[static hoisting analysis]].
