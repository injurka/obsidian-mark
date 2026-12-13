---
type: note
tags:
  - vue/core
  - vue/core/components
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Component Events & Emits

События компонента — обратный канал к props: ребёнок объявляет, что умеет сообщать наверх, и вызывает `emit` в момент действия. `defineEmits` фиксирует контракт (имена, payload, валидацию), а слушатель в родителе выглядит как обычный `v-on`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Объявление событий

Четыре формы `defineEmits` — от самой слабой типизации к самой сильной:

```ts
// 1. массив имён: только запрет слушать «чужие» события
const emit = defineEmits(['submit', 'cancel'])

// 2. объект с валидаторами: runtime-проверка payload в dev
const emit = defineEmits({
  submit: (payload: { email: string }) => Boolean(payload.email),
  cancel: null, // без валидации
})

// 3. типизация через call signatures
const emit = defineEmits<{
  (e: 'submit', payload: { email: string }): void
  (e: 'cancel'): void
}>()

// 4. Vue 3.3+: named tuple — компактнее и читаемее
const emit = defineEmits<{
  submit: [payload: { email: string }]
  cancel: []
}>()
```

| Форма | Типы payload | Runtime-валидация | Когда использовать |
|---|---|---|---|
| массив | нет | нет | быстрый прототип, JS-проект |
| объект | частично (аргументы функций) | да | публичная библиотека компонентов |
| call signatures | полная | нет | TS-проект, legacy-стиль |
| named tuple (3.3+) | полная | нет | TS-проект, дефолтный выбор |

`defineEmits` — макрос компилятора: только на верхнем уровне `<script setup>`, внутри функций и условий его вызывать нельзя.

## Типизированный payload

```vue
<!-- components/LoginForm.vue -->
<script setup lang="ts">
const emit = defineEmits<{
  submit: [payload: { email: string; password: string }]
  'update:remember': [value: boolean]
}>()

function onSubmit() {
  emit('submit', { email: 'user@example.com', password: 'secret' })
  emit('update:remember', true)
}
</script>
```

`emit('submit', {...})` проверяется по сигнатуре: перепутанный порядок аргументов или лишний payload — ошибка `vue-tsc`, а не сюрприз в рантайме.

Несколько событий одной формы объявляются в одном типе:

```ts
const emit = defineEmits<{
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
}>()
```

## Валидация событий

Валидатор получает те же аргументы, что ушли в `emit`, и возвращает `boolean`. Это dev-инструмент: в проде проверки вырезаются.

```vue
<script setup lang="ts">
const emit = defineEmits({
  submit: ({ email, password }: { email: string; password: string }) => {
    if (email && password) return true
    console.warn('Invalid submit event payload!')
    return false
  },
})

function submitForm(email: string, password: string) {
  emit('submit', { email, password })
}
</script>
```

> [!warning] Валидатор не блокирует emit
> Возврат `false` только пишет warning в консоль — событие всё равно уйдёт слушателю. Runtime-валидация — диагностика, а не гейт.

Схема: кто кого вызывает при `emit` — от валидации в ребёнке до нового props вниз.

```mermaid
sequenceDiagram
  participant P as Родитель
  participant C as Ребёнок
  participant V as Валидатор emits
  P->>C: props и слушатель on-submit
  C->>V: emit submit с payload
  V-->>C: true либо warning в dev
  C->>P: событие submit с payload
  P->>P: обработчик меняет состояние
  P->>C: новые props вниз
  Note over P,C: события не всплывают выше прямого родителя
```

## Регистр: kebab-case в шаблоне

Объявляем и эмитим в camelCase, слушаем в kebab-case — Vue сам сопоставляет варианты.

```vue-html
<!-- ребёнок эмитит emit('someEvent'), родитель слушает: -->
<MyComponent @some-event="onSome" />
<MyComponent @someEvent="onSome" />
```

Оба варианта рабочие, конвенция — kebab-case.

Для аргументов `v-model` правило то же: `emit('update:firstName')` слушается как `@update:first-name`, а объявляется в `defineEmits` как `'update:firstName'`. В in-DOM шаблонах camelCase в атрибутах невозможен в принципе — HTML приводит имена к нижнему регистру.

## `script setup` vs `defineComponent`

| Где | Объявление | Как вызвать | Доступ к `$emit` |
|---|---|---|---|
| `<script setup>` | `defineEmits<...>()` | `emit('name', payload)` | `$emit` только в шаблоне |
| `defineComponent` + `setup` | опция `emits: [...]` | `setup(props, { emit })` | `this.$emit` |
| Options API | опция `emits: {...}` | `this.$emit('name', payload)` | `this.$emit` |

```ts
import { defineComponent } from 'vue'

export default defineComponent({
  emits: {
    submit: (payload: { email: string }) => Boolean(payload.email),
  },
  setup(props, { emit }) {
    emit('submit', { email: 'user@example.com' })
  },
})
```

В `setup()` контекст не реактивен, но `emit` можно безопасно деструктурировать — функция не зависит от `this`.

## `$emit` в шаблоне и в скрипте

```vue-html
<!-- в шаблоне доступен инстансный $emit -->
<button @click="$emit('cancel')">Отмена</button>
```

Внутри `<script setup>` `$emit` не существует — там есть только функция, возвращённая `defineEmits`. Попытка обратиться к `this.$emit` в `<script setup>` — ошибка.

## Проброс событий через `v-on`

Обёртка, которая не хочет перечислять все события ребёнка, пробрасывает слушателей из `$attrs`. В Vue 3 отдельного `$listeners` нет — слушатели лежат в `$attrs` как `onXxx`.

```vue
<!-- обёртка: пробросить всё, что не объявлено как prop -->
<template>
  <BaseButton v-bind="$attrs"><slot /></BaseButton>
</template>
```

Слушатели уже лежат в `$attrs` как `onXxx`, поэтому `v-bind="$attrs"` пробрасывает их вместе с атрибутами — отдельный `v-on` не нужен (а `v-on="$attrs"` пытался бы повесить `id` и `class` как обработчики событий).

Явный проброс с преобразованием payload читается лучше и не течёт:

```vue
<script setup lang="ts">
const emit = defineEmits<{ change: [value: string] }>()

function onChange(event: Event) {
  emit('change', (event.target as HTMLInputElement).value)
}
</script>

<template>
  <input @input="onChange" />
</template>
```

> [!tip] События не всплывают
> В отличие от DOM, события компонента не поднимаются выше прямого родителя. Между соседями и глубокими уровнями — общий стор, provide/inject или шина событий, см. [[State Management Patterns]].

## События vs props-колбэки

Технически `emit('submit', x)` и `:on-submit="fn"` — почти одно и то же: и то и другое превращается в `onSubmit` в props. Разница в контракте и в том, как это читается.

| Критерий | `defineEmits` | props-колбэк (`onXxx` / функция в props) |
|---|---|---|
| Несколько слушателей | да, v-on вызывает все | один обработчик на prop |
| Типизация | сигнатуры/named tuple | обычный тип функции |
| Runtime-валидация | да (объект) | нет |
| Видно в DevTools | да, в Events | да, как prop |
| Модификаторы `v-on` (`.once`, `.stop`) | да | нет |
| Возвращаемое значение | игнорируется | можно вернуть результат |
| Совместимость с `v-model` | нативная | нет |
| Читаемость в шаблоне | `@submit="..."` — привычно | `:on-submit="..."` — шумно |

Когда что:

- **события** — действие пользователя, «факт произошёл»: `submit`, `close`, `select`, `update:modelValue`. Всё, что должно выглядеть как DOM-событие и слушаться через `v-on`.
- **props-колбэк** — не событие, а стратегия: `:format-value="fn"`, `:transform="fn"`, `:confirm="async () => boolean"`. Нужен возврат значения (валидация, подтверждение, прерывание) или функция вызывается не по действию пользователя, а по логике компонента.
- **слот** — если родителю нужно не сообщить о событии, а отрендерить свой кусок UI, см. [[Slots & Scoped Slots]].

```vue
<!-- ❌ колбэк ради «факта»: теряются .once, несколько слушателей, валидация -->
<MyDialog :on-close="() => (open = false)" />

<!-- ✅ факт — событие -->
<MyDialog @close="open = false" />

<!-- ✅ стратегия — колбэк, результат важен -->
<ConfirmDialog :confirm="async () => await api.save()" />
```

## Пример: форма с пробросом

```vue
<!-- components/LoginForm.vue -->
<script setup lang="ts">
import { reactive } from 'vue'

const emit = defineEmits<{
  submit: [payload: { email: string; password: string }]
  cancel: []
}>()

const form = reactive({ email: '', password: '' })

function onSubmit() {
  if (!form.email || !form.password) return
  emit('submit', { ...form }) // копия, а не сам reactive-объект
}
</script>

<template>
  <form @submit.prevent="onSubmit">
    <input v-model="form.email" type="email" required />
    <input v-model="form.password" type="password" required />
    <button type="submit">Войти</button>
    <button type="button" @click="emit('cancel')">Отмена</button>
  </form>
</template>
```

Правило: наружу отдаём копию (`{ ...form }`), иначе родитель получит живую ссылку на внутренний state и сможет его мутировать в обход одностороннего потока.

## Практика

**Упражнение.** Собрать `ConfirmDialog.vue` с типизированными событиями и обёртку `DialogShell.vue`, которая пробрасывает слушателей, не объявляя их. 30–40 минут.

- **Шаги:**
    1. Объяви `defineEmits<{ confirm: [payload: { id: number; comment: string }]; cancel: [] }>()` и эмить `{ ...form }`, а не reactive-объект формы.
    2. Добавь runtime-валидатор объектной формой на `confirm` (comment непустой) и вызови с пустым комментарием: warning есть, событие всё равно дошло.
    3. Сделай `DialogShell.vue` с `v-bind="$attrs"` внутри и проверь, что `@confirm` из родителя доходит до `ConfirmDialog` без объявления emits в обёртке.
    4. Замени `@confirm` на `:on-confirm` (props-колбэк) и проверь, что `.once` и второй слушатель перестают работать.
    5. В родителе смутируй полученный payload и убедись, что поля формы ребёнка не изменились — наружу ушла копия.

- **Критерий готовности:**
    - `@confirm.once` вызывает обработчик один раз; с `:on-confirm` модификатор не поддерживается.
    - Невалидный payload пишет warning, но обработчик в родителе всё равно вызван.
    - Мутация payload в родителе не меняет состояние формы в ребёнке.

**Вопросы для самопроверки.**

1. Зачем нужен `defineEmits` и почему `$emit` недоступен в `<script setup>`?
   <details><summary>Ответ</summary>defineEmits фиксирует контракт событий и возвращает функцию emit. В script setup нет инстанса с this, поэтому $emit существует только в шаблоне, а в скрипте используется возвращённая функция.</details>
2. Почему события компонента не всплывают выше прямого родителя?
   <details><summary>Ответ</summary>Это не DOM-события, а вызов обработчиков из vnode-пропсов конкретного родителя. Для связи через уровни используют общий стор или provide/inject.</details>
3. Почему в обёртке `v-on="$attrs"` ломается, а `v-bind="$attrs"` работает?
   <details><summary>Ответ</summary>В Vue 3 слушатели уже лежат в $attrs как пропсы вида onXxx, поэтому v-bind навешивает их правильно. v-on попытался бы превратить в обработчики все ключи, включая id и class.</details>

## Связанное

- [[defineEmits]]
- [[Props & One-Way Data Flow]]
- [[Component v-model]]
- [[Fallthrough Attributes & $attrs]]
- [[Component Refs & defineExpose]]
