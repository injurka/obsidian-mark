---
type: note
tags:
  - vue/core
  - vue/core/essentials
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Привязка форм и v-model

`v-model` — двусторонняя привязка для элементов форм и компонентов. На нативных элементах это сахар над парой «значение + событие», на компонентах — над пропом `modelValue` и эмитом `update:modelValue`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `defineModel` стабилен с Vue 3.4.

## Текст и textarea

```vue
<script setup lang="ts">
import { ref } from 'vue'

const message = ref('')
const bio = ref('')
</script>

<template>
  <input v-model="message" />
  <textarea v-model="bio" rows="4"></textarea>
</template>
```

> [!warning] `<textarea>{{ bio }}</textarea>` показывает текст, но не связывает его с состоянием. Для textarea нужен только `v-model`. Начальные `value`/`checked`/`selected` директива игнорирует — источник истины задаётся в `ref`.

## Чекбоксы и радио

```vue
<script setup lang="ts">
import { ref } from 'vue'

const agreed = ref(false)                 // одиночный — boolean
const langs = ref<string[]>(['ts'])       // группа — массив value
const answer = ref<'yes' | 'no'>('no')    // кастомные значения
const plan = ref<'free' | 'pro'>('free')  // radio
</script>

<template>
  <input type="checkbox" v-model="agreed" />
  <input type="checkbox" value="ts" v-model="langs" />
  <input type="checkbox" value="go" v-model="langs" />
  <input type="checkbox" v-model="answer" true-value="yes" false-value="no" />
  <label><input type="radio" value="free" v-model="plan" /> Free</label>
  <label><input type="radio" value="pro" v-model="plan" /> Pro</label>
</template>
```

`true-value` / `false-value` работают только с `v-model` и **не меняют** HTML-атрибут `value`. Невыбранный чекбокс не попадёт в нативный submit формы — для гарантированной отправки одного из двух значений используйте radio.

## Select

```vue
<script setup lang="ts">
import { ref } from 'vue'

interface User { id: number; name: string }

const selected = ref<string>('vue')
const multi = ref<string[]>([])
const user = ref<User | null>(null)
const users: User[] = [{ id: 1, name: 'Анна' }, { id: 2, name: 'Борис' }]
</script>

<template>
  <select v-model="selected">
    <option disabled value="">Выберите</option>
    <option value="vue">Vue</option>
    <option value="react">React</option>
  </select>
  <select v-model="multi" multiple>
    <option value="a">A</option>
    <option value="b">B</option>
  </select>

  <!-- :value позволяет хранить объект, а не строку -->
  <select v-model="user">
    <option :value="null">Не выбран</option>
    <option v-for="u in users" :key="u.id" :value="u">{{ u.name }}</option>
  </select>
</template>
```

Без `multiple` и без выбранного `option` значение остаётся пустым (`''`/`undefined`) — добавляйте `<option disabled value="">`.

## Модификаторы

| Модификатор | Поведение |
|---|---|
| `.lazy` | Синхронизация по `change`, а не по `input` |
| `.number` | Приводит к числу через `parseFloat`; если не парсится — оставляет строку |
| `.trim` | Обрезает пробелы по краям |

```vue
<input v-model.lazy="comment" />
<input type="number" v-model.number="age" />
<input v-model.trim="email" />
```

`.number` не валидирует: `parseFloat('12abc')` вернёт `12`, а `parseFloat('abc')` — `NaN`, и Vue сохранит исходную строку. Для строгой проверки используйте Zod/Valibot.

## Во что разворачивается v-model

Схема: круг двусторонней привязки — ввод попадает в состояние, состояние возвращается в DOM.

```mermaid
flowchart TD
  A["Пользователь меняет поле"] --> B["нативное событие input или change"]
  B --> C["слушатель v-model"]
  C --> D{".lazy включён?"}
  D -->|"да"| E["синхронизация по change"]
  D -->|"нет"| F["синхронизация по input"]
  E --> G["модификаторы number и trim"]
  F --> G
  G --> H["запись в ref или reactive"]
  H --> I["новое значение состояния"]
  I --> J["привязка value или checked"]
  J --> K["DOM показывает значение"]
```

| Элемент | Эквивалент |
|---|---|
| `<input type="text">` | `:value` + `@input` |
| `<textarea>` | `:value` + `@input` |
| `<input type="checkbox">` (boolean) | `:checked` + `@change` |
| `<input type="checkbox">` (массив) | `:checked` + `@change`, добавление/удаление `value` |
| `<input type="radio">` | `:checked` + `@change` |
| `<select>` | `:value` + `@change` |

Ручная пара нужна, когда требуется преобразование на лету, дебаунс или побочный эффект: `<input :value="raw" @input="raw = ($event.target as HTMLInputElement).value" />`.

> [!tip] `v-model` на текстовом поле обрабатывает IME-композицию: значение не обновляется, пока композиция не завершена. Свой `@input` для этого добавлять не нужно.

## v-model на компоненте: defineModel

Макрос объявляет проп `modelValue` и эмит `update:modelValue`, возвращая `ref` для чтения и записи.

```vue
<!-- BaseInput.vue -->
<script setup lang="ts">
const model = defineModel<string>({ required: true })
const title = defineModel<string>('title', { default: '' }) // именованная модель
</script>

<template>
  <input v-model="model" />
  <input v-model="title" />
</template>
```

```vue
<!-- Parent.vue -->
<BaseInput v-model="email" v-model:title="heading" />
```

Модификаторы родителя доступны через деструктуризацию:

```vue
<script setup lang="ts">
const [model, modifiers] = defineModel<string>({
  set: (value) => (modifiers.capitalize ? value[0].toUpperCase() + value.slice(1) : value),
})
</script>
```

До 3.4 роль `defineModel` играла пара `props.modelValue` + `emit('update:modelValue', value)`. Подробнее — [[Component v-model]] и [[defineModel]].

## Пример формы с валидацией

```vue
<script setup lang="ts">
import { reactive, computed } from 'vue'

interface FormState { email: string; password: string }

const form = reactive<FormState>({ email: '', password: '' })
const touched = reactive({ email: false, password: false })

const errors = computed(() => {
  const result: Partial<Record<keyof FormState, string>> = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) result.email = 'Некорректный email'
  if (form.password.length < 8) result.password = 'Минимум 8 символов'
  return result
})
const isValid = computed(() => Object.keys(errors.value).length === 0)

async function onSubmit() {
  touched.email = touched.password = true
  if (!isValid.value) return
  await fetch('/api/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(form),
  })
}
</script>

<template>
  <form novalidate @submit.prevent="onSubmit">
    <label>Email
      <input v-model.trim="form.email" type="email" @blur="touched.email = true" />
    </label>
    <p v-if="touched.email && errors.email" class="error">{{ errors.email }}</p>

    <label>Пароль
      <input v-model="form.password" type="password" @blur="touched.password = true" />
    </label>
    <p v-if="touched.password && errors.password" class="error">{{ errors.password }}</p>

    <button type="submit" :disabled="!isValid">Отправить</button>
  </form>
</template>
```

Показ ошибок по `touched` убирает красную форму сразу после открытия. Для сложных форм смотрите [[Forms & Validation (VeeValidate, FormKit, Zod)]].

## Практика

**Упражнение.** Собрать `ProfileForm.vue`: email с `.trim`, возраст с `.number`, стек технологий чекбоксами-массивом, тариф радио, менеджер через select с объектом и bio на `.lazy`. 30–40 минут.

- **Шаги:**
    1. Поставь `v-model.trim` на email и `v-model.number` на возраст. Введи `12abc` и `abc`, выводя `typeof age` — в первом случае число, во втором остаётся строка.
    2. Группа чекбоксов `langs: string[]` через `value` и одиночный чекбокс с `true-value` / `false-value`. Проверь в Elements, что HTML-атрибут value у чекбокса не изменился.
    3. `<select v-model="manager">` с `:value="u"`: выбери менеджера и проверь, что в ref лежит ссылка на объект из массива (`manager === users[1]`), а не его имя.
    4. Переведи textarea на `v-model.lazy`: при вводе ref не меняется, после blur — меняется.
    5. Показывай ошибки только после `@blur` через объект `touched`, чтобы форма не краснела при открытии.

- **Критерий готовности:**
    - `typeof age === 'number'` после цифр и `'string'` после `abc` (выведено в шаблоне).
    - `manager` — ссылка на элемент `users`, а не строка.
    - Ошибка email не появляется до первого blur.

**Вопросы для самопроверки.**

1. Почему `<textarea>{{ bio }}</textarea>` показывает текст, но не связывает его с состоянием?
   <details><summary>Ответ</summary>Интерполяция только записывает текст в DOM при первом рендере. Значение не читается обратно, а v-model вообще игнорирует начальное содержимое и берёт источник истины из ref.</details>
2. Почему `.number` не считается валидацией?
   <details><summary>Ответ</summary>Модификатор приводит значение через parseFloat: из строки 12abc получится 12, а из abc — NaN, и Vue сохранит исходную строку. Проверку диапазона и формата делают отдельно — Zod, Valibot или собственный validator.</details>
3. У чекбокса стоит `true-value="yes"`, но в DOM `input.value` равно `on`. Почему, и откуда тогда брать выбранное значение?
   <details><summary>Ответ</summary>true-value и false-value не меняют HTML-атрибут value, они работают только внутри v-model. Читать нужно связанный ref (там будет строка yes или no), а не значение DOM-узла.</details>

## Связанное

[[Component v-model]] · [[defineModel]] · [[Event Handling]] · [[Forms & Validation (VeeValidate, FormKit, Zod)]] · [[defineProps (Destructure & Defaults)]]
