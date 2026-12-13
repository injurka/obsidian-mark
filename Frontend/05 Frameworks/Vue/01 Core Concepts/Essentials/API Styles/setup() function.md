---
type: note
tags:
  - vue/core
  - vue/core/essentials
  - vue/core/api-styles
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# setup() в Options API

`setup()` — точка входа Composition API в компоненте, описанном объектом опций. Он выполняется **до** создания экземпляра: `data`, `computed`, `methods` ещё не инициализированы, `this` недоступен. Всё, что вернул `setup()`, попадает в шаблон и на `this`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). В Vapor Mode Options API не поддерживается.

## Сигнатура

```ts
import { defineComponent, ref, computed, onMounted } from 'vue'

export default defineComponent({
  props: {
    title: { type: String, required: true },
    count: { type: Number, default: 0 },
  },
  emits: ['update'],
  setup(props, context) {
    const local = ref(0)
    const doubled = computed(() => props.count * 2)

    function increment() {
      local.value++
      context.emit('update', local.value)
    }

    onMounted(() => console.log('mounted', props.title))

    return { local, doubled, increment }
  },
})
```

`defineComponent` нужен для вывода типов `props` и `this` в опциях. Без него `props` внутри `setup` будет `any` при `strict: true`.

## Аргументы: props

Первый аргумент — **реактивный** прокси пропов. Он обновляется при изменении входных данных, но сам объект менять нельзя (Vue выдаст предупреждение в dev).

```ts
import { watch } from 'vue'

setup(props) {
  // ✅ доступ через свойство — реактивность сохраняется
  watch(() => props.count, (v) => console.log(v))

  // ❌ деструктуризация теряет реактивность: count — обычное число
  const { count } = props
}
```

Если деструктуризация нужна, оборачивайте в `toRef` / `toRefs`:

```ts
import { toRef, toRefs } from 'vue'

setup(props) {
  const count = toRef(props, 'count')
  const { title } = toRefs(props)
  return { count, title }
}
```

В `<script setup>` эта проблема решена реактивным деструктурингом (стабилен с 3.5), но в `setup()` он не работает.

## Аргументы: context

Второй аргумент — объект с четырьмя полями. Он **не реактивен** и безопасно деструктурируется.

```ts
setup(props, { attrs, slots, emit, expose }) {
  console.log(attrs.class)       // fallthrough-атрибуты, аналог $attrs
  console.log(slots.default?.()) // функции слотов, аналог $slots
  emit('change', 1)              // аналог $emit
  expose({ focus })              // ограничить публичный API для template ref
}
```

| Поле | Аналог | Особенность |
|---|---|---|
| `attrs` | `$attrs` | Stateful-объект, обновляется, но его свойства **не реактивны** |
| `slots` | `$slots` | То же: не деструктурировать, читать `slots.x` |
| `emit` | `$emit` | Типизируется через `emits` в опциях или `defineEmits` в `<script setup>` |
| `expose` | — | Функция `expose({ ... })` или `expose()` — «закрыть» инстанс |

> [!warning] Побочные эффекты на изменения `attrs` или `slots` вешайте в `onBeforeUpdate`: подписки на них нет, объект просто обновляется перед каждым рендером.

## Возвращаемое значение

Схема: что происходит между вызовом `setup()` и первым рендером — куда попадает возвращённое значение.

```mermaid
flowchart TD
  A["инициализация компонента"] --> B["setup(props, context)"]
  B --> C["ref, computed, watch, onMounted"]
  C --> D{"что вернул setup?"}
  D -->|"объект"| E["поля микшируются в контекст рендера"]
  D -->|"render-функция"| F["шаблон не используется, рендер вручную"]
  E --> G["ref без .value в шаблоне"]
  E --> H["в Options API через this"]
  F --> J["expose и template ref: публичный API"]
  G --> K["первый рендер"]
  H --> K
  J --> K
```

Объект из `setup()` микшируется в контекст рендера:

```ts
setup() {
  const count = ref(0)
  const double = () => count.value * 2
  return { count, double }
}
```

- `ref` в шаблоне разворачивается автоматически (`{{ count }}`, а не `count.value`).
- Функции становятся методами, доступными как `@click="double"`.
- В Options API к ним можно обращаться через `this.count`, `this.double` — но только после `setup`.
- Объект **не** должен содержать `ref` на сам компонент и не должен быть асинхронным.

Возврат render-функции вместо объекта отменяет доступ к остальным свойствам:

```ts
import { h, ref } from 'vue'

setup(props, { expose }) {
  const count = ref(0)
  const increment = () => count.value++
  expose({ increment }) // иначе снаружи ничего не видно

  return () => h('button', { onClick: increment }, count.value)
}
```

## Чего в setup() нет

- **`this`.** Внутри `setup` `this` равен `undefined`. Нельзя вызвать `this.$refs`, `this.$router`, метод из `methods` или `data`. Всё, что нужно, импортируется или берётся из аргументов.
- **Опций экземпляра.** `data`, `props` (кроме аргумента), `computed`, `watch`, `methods` ещё не созданы.
- **Асинхронности без Suspense.** `async setup()` работает только внутри `<Suspense>`; в остальных случаях компонент «зависнет» и не отрендерится. Suspense в Vue 3.5–3.6 всё ещё экспериментален.

```ts
// ❌ не сработает вне Suspense
export default defineComponent({
  async setup() {
    const data = await fetch('/api').then((r) => r.json())
    return { data }
  },
})
```

## Когда нужен setup(), а не <script setup>

`<script setup>` компилируется **в** `setup()` — это тот же рантайм, только с автоматическим возвратом и лучшим выводом типов. Остаются случаи, где нужен именно объект опций:

| Сценарий | Почему `setup()` |
|---|---|
| HOC / компонент-обёртка | Нужно вернуть render-функцию, а не шаблон |
| Программный рендер (таблицы, редакторы) | Шаблон не выражает динамику, нужен `h()` |
| Библиотечный компонент с `expose` и точным контролем | Явный контракт и возврат render-функции |
| Постепенный переход с Options API | `setup()` можно добавить в существующий объект рядом с `data`/`methods` |
| Нужны и `setup`, и обычный `<script>` с побочными эффектами модуля | В `<script setup>` второй `<script>` возможен, но ограничен |

```ts
// HOC: оборачивает компонент и прокидывает пропы
import { defineComponent, h, type Component } from 'vue'

export function withLoading(Inner: Component, loading: Component) {
  return defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => (attrs.loading ? h(loading) : h(Inner, attrs, slots))
    },
  })
}
```

## Сравнение с <script setup>

| | `setup()` | `<script setup>` |
|---|---|---|
| Boilerplate | Нужен `return`, `components`, `props` | Автоматически |
| Вывод типов | Через `defineComponent` | Прямой, лучший |
| Render-функция | Да | Нет (нужен отдельный `<script>`) |
| Производительность | Прокси-обёртка над возвратом | Шаблон в той же области видимости, без прокси |
| Читаемость | Средняя | Высокая |
| Рекомендация | HOC, библиотеки, миграция | По умолчанию для всех SFC |

## Связанное

[[script setup]] · [[Composition API (Modern)]] · [[Options API (Classic)]] · [[Render Function]] · [[Fallthrough Attributes & $attrs]]
