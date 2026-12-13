---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Forms & Validation (VeeValidate, FormKit, Zod)

Форма — три независимых слоя: **схема** (что валидно), **состояние формы** (значения, ошибки, «отправляется») и **UI** (разметка, ошибки, доступность). Схема должна быть одна на клиенте и сервере, иначе валидация неизбежно разъедется. VeeValidate и FormKit закрывают второй и третий слой по-разному, Zod — первый.

> [!info] Актуально на декабрь 2026: `zod` 4.6.7, `vee-validate` 4.15.1 + `@vee-validate/zod` 4.15.1, `@formkit/vue` 2.10.0 + `@formkit/zod` 2.10.0, Vue 3.5.47.

## Схема как контракт: Zod 4

Zod-схема даёт тип (`z.infer`), парсер (`parse`/`safeParse`) и ошибки с путями до полей. Один файл импортируют и компонент, и серверный хендлер: на сервере — `readValidatedBody(event, signupSchema.parse)`.

```ts
// shared/schemas/signup.ts
import { z } from 'zod'

export const signupSchema = z.object({
  email: z.email('Некорректный email'),
  password: z.string().min(10, 'Минимум 10 символов'),
  age: z.number().int().min(18, 'Только с 18 лет'),
})

export type SignupInput = z.infer<typeof signupSchema>
```

Что важно в Zod 4:

- строковые форматы вынесены наверх: `z.email()`, `z.url()`, `z.uuid()`, `z.iso.datetime()` вместо `z.string().email()`;
- `safeParse()` возвращает `{ success: true, data }` или `{ success: false, error }`; `z.treeifyError(error)` даёт дерево ошибок по форме данных, `z.flattenError(error)` — плоский список;
- `z.infer<typeof schema>` — единственный источник типа формы, не дублируй его руками.

## VeeValidate 4: useForm + toTypedSchema

VeeValidate headless: разметку и стили пишешь сам, библиотека держит значения, ошибки и статусы. Связка с Zod — `toTypedSchema` из `@vee-validate/zod`.

```vue
<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'
import { signupSchema, type SignupInput } from '@/shared/schemas/signup'

const { handleSubmit, errors, defineField, isSubmitting, setErrors } = useForm<SignupInput>({
  validationSchema: toTypedSchema(signupSchema),
  initialValues: { email: '', password: '', age: 18 },
})
const [email, emailProps] = defineField('email')
const [password, passwordProps] = defineField('password')

const onSubmit = handleSubmit(async (values) => {
  const response = await fetch('/api/signup', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values),
  })
  if (response.status === 409) setErrors({ email: 'Этот email уже занят' })
}, ({ errors }) => {
  const first = Object.keys(errors)[0] // фокус на первое невалидное поле
  if (first) document.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
})
</script>

<template>
  <form novalidate @submit="onSubmit">
    <label for="email">Email</label>
    <input id="email" v-model="email" v-bind="emailProps" name="email" type="email"
           :aria-invalid="Boolean(errors.email)" aria-describedby="email-error">
    <p v-if="errors.email" id="email-error" role="alert">{{ errors.email }}</p>

    <label for="password">Пароль</label>
    <input id="password" v-model="password" v-bind="passwordProps" name="password" type="password"
           :aria-invalid="Boolean(errors.password)">
    <p v-if="errors.password" role="alert">{{ errors.password }}</p>
    <button type="submit" :disabled="isSubmitting">Создать</button>
  </form>
</template>
```

`defineField` возвращает пару `[значение, атрибуты]`: атрибуты содержат `onBlur`/`onInput` для режима валидации, поэтому `v-bind="emailProps"` обязателен рядом с `v-model`. `novalidate` отключает браузерные пузыри — сообщения должны быть твоими, иначе они не попадут в `aria-describedby`.

## Массивы и вложенные поля

`useFieldArray` даёт записи с устойчивым `key`, добавление и удаление; путь поля — строка `links[0].url`.

```ts
const linksSchema = z.object({
  links: z.array(z.object({ title: z.string().min(1, 'Название'), url: z.url('Ссылка') }))
    .min(1, 'Добавьте ссылку').max(5, 'Не больше пяти'),
})
```

```vue
<script setup lang="ts">
import { useFieldArray, useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { linksSchema } from '@/shared/schemas/links'

const { handleSubmit } = useForm({ validationSchema: toTypedSchema(linksSchema) })
const onSubmit = handleSubmit(() => {}) // отправка в этом примере не нужна
const { fields, push, remove, errors } = useFieldArray<{ title: string; url: string }>('links')
</script>

<template>
  <form @submit="onSubmit">
    <div v-for="(field, index) in fields" :key="field.key">
      <input v-model="field.value.title" :name="`links[${index}].title`">
      <input v-model="field.value.url" :name="`links[${index}].url`" type="url">
      <button type="button" @click="remove(index)">Удалить</button>
    </div>
    <p v-if="errors.links" role="alert">{{ errors.links }}</p>
    <button type="button" @click="push({ title: '', url: '' })">Добавить</button>
  </form>
</template>
```

Ошибки по вложенным путям приходят в `errors` той же структурой, что и значения; точечно — `useField('links[0].title')` и `setFieldValue('links[2].title', value)`.

## Асинхронная валидация

Проверка уникальности email — единственный честный случай асинхронной валидации на клиенте. Zod поддерживает `refine` с async-функцией, VeeValidate дожидается результата.

```ts
export const signupSchema = z.object({
  email: z.email('Некорректный email'),
  password: z.string().min(10, 'Минимум 10 символов'),
}).refine(async (input) => !(await isEmailTaken(input.email)), {
  path: ['email'],
  error: 'Email уже используется',
})
```

Правила: дебаунс 300–500 мс и отмена предыдущего запроса (`AbortController`), ошибка сети не блокирует submit, сервер всё равно проверяет уникальность в транзакции — между проверкой и вставкой есть окно гонки.

## Ошибки и доступность

- `aria-invalid="true"` на поле + `aria-describedby` на текст ошибки;
- `role="alert"` на контейнере ошибки объявляет её при появлении;
- фокус на первое невалидное поле после submit;
- в длинных формах — сводка ошибок вверху со ссылками на поля;
- не блокируй кнопку до первой попытки: серая кнопка не объясняет, что не так;
- ошибка только красным цветом не работает — нужен текст.

## FormKit 2.10: декларативные поля

FormKit генерирует разметку, метки, сообщения и `aria`-связки сам. Правила задаются строкой (`validation="required|email"`), а Zod-схема подключается через `@formkit/zod`: `createZodPlugin(schema, submitCallback)` возвращает пару `[плагин, обработчик submit]`.

```ts
// src/forms/signup-plugin.ts
import { createZodPlugin } from '@formkit/zod'
import { signupSchema } from '@/shared/schemas/signup'

export const [zodPlugin, submitSignup] = createZodPlugin(signupSchema, async (values) => {
  await fetch('/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) })
})
```

Плагин регистрируется один раз: `createApp(App).use(plugin, defaultConfig({ plugins: [zodPlugin] }))`.

```vue
<template>
  <FormKit type="form" :actions="false" submit-label="Создать аккаунт" @submit="submitSignup">
    <FormKit type="email" name="email" label="Email" validation="required" />
    <FormKit type="password" name="password" label="Пароль" validation="required|length:10" />
  </FormKit>
</template>
```

Плюс FormKit — скорость: поля с доступностью и темой из коробки. Минус — свой слой схем, свой синтаксис правил и вес рантайма.

## Сравнение подходов

| Критерий | VeeValidate 4.15 | FormKit 2.10 | Только Zod |
|---|---|---|---|
| Модель | headless-композаблы | декларативные поля + schema | ручное состояние |
| Разметка | своя | генерируется | своя |
| Zod | `toTypedSchema()` | `createZodPlugin()` | нативно |
| a11y из коробки | нет, связки руками | да (label, messages) | нет |
| Массивы | `useFieldArray` | `type="list"` | вручную |
| Вес | ~10 КБ, tree-shakeable | заметно больше | 0 сверх Zod |
| Когда брать | своя дизайн-система | быстрый CRUD, админки | микроформы |

Смешивать VeeValidate и FormKit в одной форме нельзя: два источника ошибок дадут конфликтующие сообщения.

Схема: как значение из поля превращается в ошибку или уходит на сервер.

```mermaid
flowchart TD
  I["input и v-model"] --> S["Zod safeParse"]
  S -->|"success"| OK["values на сервер"]
  S -->|"error"| E["issues с путями"]
  E --> A["aria-invalid<br/>и role=alert"]
  E --> F["фокус на первое поле"]
  OK --> SRV["сервер:<br/>та же схема"]
  SRV -->|"422, 409"| E
```

## Связанное

- [[Form Input Bindings & v-model]] — базовые связки полей и модификаторы.
- [[Component v-model]] — свои поля через `defineModel`.
- [[Accessibility (a11y) & vue-a11y]] — `aria-invalid`, `role="alert"` и фокус-менеджмент.
- [[Nuxt Server (Nitro) & Modules]] — общая схема в `readValidatedBody`.
- [[TypeScript with Vue]] — `z.infer` и типизация `useForm`.
