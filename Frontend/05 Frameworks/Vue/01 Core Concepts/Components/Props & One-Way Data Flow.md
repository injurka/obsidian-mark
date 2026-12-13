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

# Props & One-Way Data Flow

Props — единственный штатный канал данных «сверху вниз»: родитель передаёт значения, ребёнок читает их как аргументы функции рендера и не пишет обратно. Всё, что ребёнку нужно изменить в родителе, уходит наверх событиями, поэтому владелец состояния всегда один и его легко найти.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

Схема: один владелец состояния — данные идут вниз по props, намерения поднимаются событиями.

```mermaid
flowchart TB
  S["Состояние родителя: единственный владелец"] -->|"props вниз"| C["Ребёнок: readonly-прокси"]
  C -->|"emit вверх: submit, update:modelValue"| H["Обработчик в родителе"]
  H -->|"мутация состояния"| S
  C -.->|"прямая мутация props"| X["warning в dev, рассинхрон в prod"]
```

## Объявление props

В `<script setup>` props объявляются макросом `defineProps` — либо типом (TS), либо runtime-объектом (JS-валидация). Смешивать type- и runtime-объявление в одном вызове нельзя: выбирай одно.

```vue
<!-- components/UserCard.vue -->
<script setup lang="ts">
interface Props {
  name: string
  age?: number
}

const props = defineProps<Props>()
</script>

<template>
  <article class="card">
    <h3>{{ props.name }}</h3>
    <p v-if="props.age">{{ props.age }} лет</p>
  </article>
</template>
```

В шаблоне `props.` можно опускать: `{{ name }}` работает так же. Сам объект `props` нужен в скрипте — например, чтобы передать его целиком в композабл.

```ts
// runtime-объявление: те же опции, что у `props` в Options API
import type { PropType } from 'vue'

const props = defineProps({
  name: { type: String, required: true },
  tags: { type: Array as PropType<string[]>, default: () => [] },
})
```

Runtime-объявление не выводит типы само — нужен `PropType<T>` из `vue`, иначе массив приедет как `unknown[]`.

## Runtime-валидация

Валидация работает только в dev-сборке и пишет в консоль браузера: это документация контракта для потребителей компонента, а не защита от плохих данных в проде.

| Опция | Смысл | Когда проверяется |
|---|---|---|
| `type` | конструктор или массив конструкторов | при каждом обновлении props |
| `required` | обязательность (warning, если не передан) | при монтировании и обновлении |
| `default` | значение по умолчанию; для `Object`/`Array` — фабрика | когда пришёл `undefined` |
| `validator(value, props)` | своя проверка, вернуть `boolean` | при каждом изменении значения |

```vue
<script setup lang="ts">
defineProps({
  status: {
    type: String,
    required: true,
    validator: (value: string) => ['idle', 'loading', 'error'].includes(value),
  },
})
</script>
```

`null` и `undefined` проходят любую проверку типа — `type: Number` не поймает `null`. Если `null` недопустим, добавь это в `validator` или в тип.

## Дефолты: `withDefaults` и реактивный деструктуринг

До 3.5 дефолты для типизированных props задавались только через `withDefaults` — обёртку компилятора. С 3.5 (стабильно) работает обычный JS-синтаксис дефолтов при деструктуризации.

```vue
<!-- Старый способ: withDefaults, работает и сейчас -->
<script setup lang="ts">
const props = withDefaults(
  defineProps<{ size?: 'sm' | 'md' | 'lg'; items?: string[] }>(),
  { size: 'md', items: () => [] }, // ссылочные типы — только фабрикой
)
</script>
```

```vue
<!-- Vue 3.5+: дефолт пишется как обычное присваивание -->
<script setup lang="ts">
const { size = 'md', count = 0 } = defineProps<{
  size?: 'sm' | 'md' | 'lg'
  count?: number
}>()
</script>
```

| Критерий | `withDefaults` | Деструктуринг (3.5+) |
|---|---|---|
| Версия | 3.3+ | 3.5+ |
| Синтаксис | объект опций | обычный JS |
| Реактивность значений | сохраняется | сохраняется (компилятор подставляет `props.`) |
| Ссылочные дефолты | фабрика | литерал, у каждого экземпляра свой |
| Читаемость | шумная обёртка | ближе к обычному коду |

## Реактивный деструктуринг: как это работает

Компилятор `<script setup>` переписывает обращения к деструктурированным props в `props.foo`. Реактивность не теряется — но только там, где Vue видит именно обращение к переменной.

```ts
const { foo } = defineProps<{ foo?: string }>()

watchEffect(() => {
  console.log(foo) // компилятор превращает в props.foo — слежение работает
})

// ❌ передали значение — реактивность теряется
watch(foo, () => { /* не сработает */ })

// ✅ передали геттер
watch(() => foo, () => { /* работает */ })
useComposable(() => foo)
```

Правило простое: если значение уходит из компонента в функцию, оборачивай его в геттер `() => propName` (или нормализуй через `toValue` внутри композабла).

## Readonly-природа props

Объект, который получает `setup`, — поверхностный readonly-прокси: запись в корневые ключи в dev даёт warning, в prod молча игнорируется.

```ts
const props = defineProps<{ title: string; config: { theme: string } }>()

props.title = 'новый'       // ❌ warning, значение не изменится
props.config.theme = 'dark' // ⚠️ технически сработает: readonly поверхностный
```

Глубокая мутация вложенного объекта — не «разрешённый API», а дырка в одностороннем потоке: родитель не узнает об изменении, и данные разъедутся.

## Однонаправленный поток

```text
родитель (владеет state)
   │  props ↓
ребёнок (читает, показывает)
   │  emit ↑ «хочу изменить»
родитель (меняет state) → props обновились → ребёнок перерисовался
```

1. props — только вход; выход ребёнка — события (`defineEmits`) или `v-model`.
2. Ребёнок не решает, каким станет состояние родителя, он сообщает о намерении.
3. Нужно «локальное» значение, производное от prop, — создавай копию явно и синхронизируй намеренно.

## Антипаттерн: мутация props

```vue
<!-- ❌ ребёнок молча ломает данные родителя -->
<script setup lang="ts">
const props = defineProps<{ open: boolean }>()
function close() {
  props.open = false // warning в dev, рассинхрон в prod
}
</script>
```

```vue
<!-- ✅ ребёнок просит, родитель решает -->
<script setup lang="ts">
defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const close = () => emit('update:open', false)
</script>
```

Если компонент редактирует значение формы, а не просто показывает его, нужен `v-model` на компоненте: он легализует двусторонний поток через prop + событие `update:*`, см. [[Component v-model]].

## props vs attrs

Атрибуты, которые компонент не объявил ни как props, ни как emits, попадают в `$attrs` и по умолчанию наследуются корневым элементом.

| | props | attrs |
|---|---|---|
| Как попал | объявлен в `defineProps` | не объявлен |
| Регистр ключей в JS | camelCase | как в разметке (`foo-bar`) |
| Реактивность объекта | да | нет (обновляется, но не реактивен) |
| `class` / `style` | объявлять не нужно | сливаются с классами корня |
| Слушатели `@click` | объявляются как emits | попадают как `onClick` |

Подробности — в [[Fallthrough Attributes & $attrs]].

## Регистр: camelCase в JS, kebab-case в шаблоне

Объявляем в camelCase (валидный JS-идентификатор), передаём в шаблоне kebab-case — так принято и так обязательно в in-DOM шаблонах.

```vue-html
<!-- объявлено: greetingMessage -->
<Greeting greeting-message="привет" />
<Greeting :greeting-message="msg" />

<!-- 3.4+: одноимённый шорткат === :greeting-message="greetingMessage" -->
<Greeting :greeting-message />
```

PascalCase для тегов компонентов, kebab-case для их props и событий — конвенция Vue, а не требование рантайма: `:greetingMessage` тоже сработает, но выбьется из стиля проекта.

## Boolean-кастинг

Props с типом `Boolean` ведут себя как нативные boolean-атрибуты: пустое присутствие означает `true`, отсутствие — `false`.

```vue-html
<!-- при defineProps<{ disabled?: boolean }>() -->
<MyButton disabled />          <!-- :disabled="true" -->
<MyButton />                   <!-- :disabled="false" -->
<MyButton :disabled="false" /> <!-- тоже false, каст не применяется -->
```

| Объявление | `<Comp disabled>` | Комментарий |
|---|---|---|
| `Boolean` | `true` | классический каст |
| `[Boolean, Number]` | `true` | Boolean первым |
| `[Number, Boolean]` | `true` | каст всё равно применяется |
| `[Boolean, String]` | `true` | Boolean раньше String |
| `[String, Boolean]` | `''` | String раньше — строка побеждает |

Если нужен «флаг, который иногда строка», союз `[String, Boolean]` — почти всегда ошибка дизайна: пустая строка останется строкой.

## `$props`

`$props` — resolved-объект props в шаблоне (то же, что `props` из `defineProps`, но как свойство инстанса). В нём только объявленные props, поэтому «пробросить всё, кроме перечисленного» через него нельзя.

```vue-html
<pre>{{ $props }}</pre>
<Child v-bind="$props" />
```

`v-bind="$props"` пробрасывает объявленные props дочернему компоненту — иногда полезно в обёртках, но чаще обёртке нужен `$attrs`.

## Практика

**Упражнение.** Собрать `ProgressBar.vue` на типизированных props с дефолтами и `SyncStatus.vue` с runtime-валидацией, попутно поймав потерю реактивности при деструктуризации и мутацию props. 35–40 минут.

- **Шаги:**
    1. Объяви props `value`, `variant`, `labels`, `animate` через `defineProps<...>()` и `withDefaults`, где `labels` — фабрика `() => []`.
    2. Переведи объявление на деструктуринг 3.5+ с дефолтами (`const { value = 0, variant = 'line' } = defineProps<...>()`). Проверь, что `watchEffect(() => value)` видит изменения, а `watch(value, ...)` — нет, и почини геттером.
    3. В `SyncStatus.vue` объяви prop `status` с runtime-валидатором по списку значений и передай невалидное — поймай warning в консоли.
    4. Проверь Boolean-кастинг: `<ProgressBar animate />`, `<ProgressBar />`, `<ProgressBar :animate="false" />` — сравни значения в DevTools.
    5. Смутируй props: `props.value = 50` (warning) и `props.labels.push('x')` (сработает, родитель не узнает). Замени на emit и копию массива.

- **Критерий готовности:**
    - Warning о невалидном `status` появляется в dev-сборке.
    - `watch(() => value, ...)` срабатывает при смене prop; присваиваний в `props.*` в компоненте не осталось.
    - `<ProgressBar animate />` даёт true, `<ProgressBar :animate="false" />` — false.

**Вопросы для самопроверки.**

1. Почему `props.title = 'x'` не работает, а `props.config.theme = 'dark'` работает?
   <details><summary>Ответ</summary>Объект props — поверхностный readonly-прокси: защищены только корневые ключи. Вложенный объект остаётся тем же объектом, что у родителя, поэтому его мутация проходит молча и разъезжается с состоянием родителя.</details>
2. Почему `watch(foo, ...)` после `const { foo } = defineProps()` не срабатывает, а `watchEffect` — срабатывает?
   <details><summary>Ответ</summary>Компилятор переписывает обращения к foo на props.foo, поэтому в watchEffect чтение остаётся реактивным. В watch передаётся уже вычисленное значение, а не источник — нужен геттер вида () => foo.</details>
3. Объявлено `[String, Boolean]`, в шаблоне использовано `<Comp flag />`. Что придёт в prop?
   <details><summary>Ответ</summary>Пустая строка: String стоит раньше Boolean, поэтому пустой атрибут кастуется в строку, и булев каст не применяется. Флаг «иногда строка» почти всегда ошибка дизайна пропа.</details>

## Связанное

- [[defineProps (Destructure & Defaults)]]
- [[Component Events & Emits]]
- [[Component v-model]]
- [[Fallthrough Attributes & $attrs]]
- [[Props Stability & Component Updates]]
