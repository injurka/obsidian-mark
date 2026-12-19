---
type: note
tags: [vue/styling]
level: basic
status: stable
verified: 2026-12-18
vue_version: "3.5.47"
---

# Доступность во Vue

Попробуйте оформить заказ без мыши. Должно быть понятно, где находится фокус, как исправить ошибку и что изменилось после отправки.

## Клавиатура и форма

Используйте `button` для действия и ссылку для перехода. У кнопки уже есть поддержка Enter и пробела. Подпись поля остаётся видимой, даже когда пользователь ввёл текст. Ошибка связана с полем через `aria-describedby`.

```vue
<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'

const email = ref('')
const error = ref('')
const result = ref('')
const field = useTemplateRef<HTMLInputElement>('contactField')

async function submit() {
  result.value = ''
  error.value = email.value.trim() ? '' : 'Введите адрес электронной почты'
  if (error.value) {
    await nextTick()
    field.value?.focus()
    return
  }
  result.value = 'Поле заполнено'
}
</script>

<template>
  <form @submit.prevent="submit">
    <label for="contact">Почта</label>
    <input id="contact" ref="contactField" v-model="email" type="email" required
      :aria-invalid="!!error" :aria-describedby="error ? 'problem' : undefined">
    <p v-if="error" id="problem">{{ error }}</p>
    <button type="submit" formnovalidate>Проверить заполнение</button>
    <p role="status">{{ result }}</p>
  </form>
</template>

<style>
:focus-visible { outline: 3px solid #2966cc; outline-offset: 3px; }
</style>
```

Здесь кнопка запускает собственную проверку заполнения. Для реальной формы добавьте проверку формата и обработку ответа сервера. `role="status"` позволяет озвучить результат без переноса фокуса.

## Переход на другую страницу

В SPA переход сохраняет документ. Фокус может остаться на ссылке меню. Поместите ссылку пропуска перед навигацией, а после смены пути переместите фокус на начало основного содержимого. Смена фильтра в query не должна прерывать ввод.

```vue
<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const main = useTemplateRef<HTMLElement>('main')
watch(() => route.path, () => {
  if (!route.hash) main.value?.focus()
}, { flush: 'post' })
</script>

<template>
  <a href="#content">Перейти к содержимому</a>
  <nav aria-label="Основное меню"><RouterLink to="/">Каталог</RouterLink></nav>
  <main id="content" ref="main" tabindex="-1"><RouterView /></main>
</template>
```

Здесь используется history-режим. В hash-режиме перехватите клик по ссылке пропуска и вызовите `main?.focus()`, чтобы не менять адрес маршрута. Значение `tabindex="-1"` разрешает программный фокус и сохраняет обычный порядок Tab.

## Практика

- [ ] Перейдите к кнопке клавишей Tab и отправьте пустую форму. Фокус должен вернуться в поле.
- [ ] Заполните поле и повторите отправку. Проверьте объявление результата экранным диктором.
- [ ] Откройте другой маршрут, затем смените только query. При смене query фокус должен остаться на фильтре.
- [ ] Проверьте обратный обход через Shift+Tab и видимость рамки в обеих темах.

## Связанное

- [[Lab 02 — Component API]]
- [[Lab 03 — Router and Data]]
- [[Visual & A11y Testing (Storybook)]]
- [Доступность в руководстве Vue](https://vuejs.org/guide/best-practices/accessibility.html)
