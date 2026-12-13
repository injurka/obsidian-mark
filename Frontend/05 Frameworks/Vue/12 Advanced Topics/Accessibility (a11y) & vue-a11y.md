---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Accessibility (a11y) & vue-a11y

Доступность — это качество разметки, а не отдельная фича: семантические теги, порядок фокуса, клавиатурная навигация. Vue не добавляет её автоматически — `<div @click>` остаётся для скринридера текстом, а `<Teleport>` меняет порядок табуляции.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `eslint-plugin-vuejs-accessibility` 2.6.3, `axe-core` 4.14.1, `@vueuse/core` 15.1.0.

## Семантика важнее ARIA

Браузер уже знает поведение нативных элементов: `<button>` фокусируется по Tab, реагирует на Enter и Space, имеет роль и озвучивается как кнопка. Каждый добавленный `role` — обязательство вручную реализовать то, что браузер даёт бесплатно.

| Нужно | Нативный элемент | Что НЕ надо добавлять |
|---|---|---|
| Действие | `<button type="button">` | `role="button"`, `tabindex`, `@keydown.enter` |
| Переход | `<a href>`, `<RouterLink>` | `role="link"` |
| Поле формы | `<input>`, `<select>`, `<textarea>` | `role="textbox"` |
| Заголовок | `<h2>`–`<h3>` по иерархии | `role="heading"`, `aria-level` |
| Область | `<header>`, `<nav>`, `<main>`, `<footer>` | `role="banner"`, `role="navigation"` |

❌ Клик по `div` недоступен с клавиатуры и не озвучивается как действие. ✅ Действие — отдельной кнопкой, клик по карточке остаётся удобством мыши:

```vue
<div class="card" @click="select(post)">{{ post.title }}</div>

<article class="card" @click="select(post)">
  <h3>{{ post.title }}</h3>
  <button type="button" @click.stop="select(post)">Открыть</button>
</article>
```

## ARIA: только когда семантики нет

Правило W3C: «No ARIA is better than bad ARIA». ARIA меняет представление для вспомогательных технологий, но не добавляет поведение.

- `aria-label` — имя, если видимого текста нет (иконка-кнопка); `aria-labelledby` — имя из видимого текста по `id`.
- `aria-describedby` — подсказка или текст ошибки, но не имя; `aria-invalid="true"` — ошибка поля.
- `aria-live="polite"` / `role="status"` — объявление асинхронных изменений; `aria-hidden="true"` — только для декоративного.

ID для связки «поле ↔ ошибка» генерируй через `useId()` (Vue 3.5+): `<label :for="inputId">`, `<input :id="inputId" :aria-describedby="error ? errorId : undefined">`. Значение уникально для каждого экземпляра и стабильно при SSR.

## Фокус-менеджмент: модалки и Teleport

Модалка обязана сохранить текущий фокус, перевести его внутрь панели, удержать Tab, закрыться по Escape и вернуть фокус на кнопку-открывашку. Фон блокируется атрибутом `inert`, а не `aria-hidden`: скринридер не должен терять активный элемент.

Схема: жизненный цикл фокуса при открытии и закрытии модального окна.

```mermaid
stateDiagram-v2
  state "Страница, фокус на кнопке" as Page
  state "Открытие: сохранение activeElement" as Opening
  state "Первый фокусируемый в панели" as First
  state "Tab и Shift Tab внутри панели" as Trap
  state "Escape или клик по фону" as Closing
  state "Возврат фокуса на кнопку" as Restore
  Page --> Opening: клик или Enter
  Opening --> First: nextTick и focus
  First --> Trap: Tab
  Trap --> Trap: Tab по кругу
  Trap --> Closing: Escape
  Closing --> Restore: previouslyFocused.focus
  Restore --> Page
```

`<Teleport to="body">` выносит разметку в конец `<body>`, поэтому Tab идёт по DOM, а не по дереву компонентов: телепортированная модалка оказывается после всего содержимого страницы.

```vue
<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
const panel = ref<HTMLElement | null>(null)
const titleId = useId()
let opener: HTMLElement | null = null

const focusables = () => (panel.value ? [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)] : [])

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') return emit('close')
  if (event.key !== 'Tab') return
  const first = focusables()[0]
  const last = focusables().at(-1)
  if (!first || !last) return
  // на краю списка возвращаем Tab в начало или в конец панели
  if (document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault()
    ;(event.shiftKey ? last : first).focus()
  }
}

watch(() => props.open, async (open) => {
  if (!open) return opener?.focus()
  opener = document.activeElement as HTMLElement | null
  await nextTick()
  focusables()[0]?.focus()
})

onBeforeUnmount(() => opener?.focus())
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="backdrop" @click.self="emit('close')">
      <div ref="panel" role="dialog" aria-modal="true" :aria-labelledby="titleId" @keydown="onKeydown">
        <h2 :id="titleId">{{ title }}</h2>
        <slot />
        <button type="button" @click="emit('close')">Закрыть</button>
      </div>
    </div>
  </Teleport>
</template>
```

## Клавиатурная навигация

- Порядок фокуса = порядок DOM; `order` во flex меняет вид, но не Tab. `tabindex="0"` — в естественный порядок, `tabindex="-1"` — только программный фокус, положительные значения ломают порядок.
- Составные виджеты (табы, меню, combobox) — одна точка входа в Tab, внутри — стрелки (паттерн ARIA APG); `Escape` закрывает поповеры.
- `RouterLink` рендерит настоящий `<a href>`, поэтому «открыть в новой вкладке» работает без доработок.

## Skip-link и смена маршрута

Skip-link — первый фокусируемый элемент; виден только при фокусе. В SPA фокус после навигации остаётся на старом месте, поэтому его возвращают вручную.

```vue
<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
const route = useRoute()
const main = ref<HTMLElement | null>(null)
// после навигации возвращаем фокус в начало страницы
watch(() => route.fullPath, () => main.value?.focus())
</script>
<template>
  <a class="skip-link" href="#main">Перейти к содержимому</a>
  <main id="main" ref="main" tabindex="-1"><slot /></main>
</template>
```

CSS: `.skip-link { position: fixed; left: -9999px }`, а в состоянии `.skip-link:focus { left: 1rem }` — иначе ссылка видна всегда.

## prefers-reduced-motion

Пользователи с вестибулярными расстройствами отключают анимации на уровне ОС: убирай сдвиги и масштабирование, оставляй смену прозрачности.

```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

В JS выбор анимации даёт `usePreferredReducedMotion()` из `@vueuse/core` (`'reduce' | 'no-preference'`).

## Автоматика: ESLint и axe

Статика ловит ошибки разметки, axe — проблемы отрендеренного DOM (контраст, имя, роли). Ни то, ни другое не заменяет проверку с клавиатурой и скринридером.

```js
// eslint.config.js
import pluginVueA11y from 'eslint-plugin-vuejs-accessibility'

export default [
  ...pluginVueA11y.configs['flat/recommended'],
  { rules: { 'vuejs-accessibility/no-autofocus': 'off' } },
]
```

```ts
// ModalDialog.a11y.test.ts — axe в компонентном тесте
import { mount } from '@vue/test-utils'
import axe from 'axe-core'
import { expect, it } from 'vitest'

it('не имеет нарушений доступности', async () => {
  const wrapper = mount(ModalDialog, { props: { open: true, title: 'Вход' }, attachTo: document.body })
  const { violations } = await axe.run(wrapper.element.ownerDocument)
  expect(violations).toEqual([])
  wrapper.unmount()
})
```

Для E2E — `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag21a']).analyze()` из `@axe-core/playwright`. Пакет `vitest-axe` (0.1.0, 2022) заброшен.

## Типичные ошибки Vue-разметки

| Разметка | Проблема | Как правильно |
|---|---|---|
| `<div @click>` | нет роли, фокуса, клавиатуры | `<button type="button">` |
| `<a href="#" @click.prevent>` | ссылка ведёт «в никуда» | `<button>` для действий |
| `<label>` без `for` | поле без имени | `:for="inputId"` через `useId()` |
| `aria-hidden` на кнопке | фокус в «скрытом» элементе | скрывать только декоративное |
| `tabindex="3"` | ломает порядок Tab | только `0` / `-1` |

## Практика

**Упражнение.** Аудит кастомного дропдауна и модалки — 30–40 минут.

- Шаги:
  1. Подключить `eslint-plugin-vuejs-accessibility` (`flat/recommended`) и починить все ошибки в двух компонентах.
  2. Дропдаун: заменить `<div @click>` на `<button type="button">` с `aria-expanded` и `aria-controls`, добавить закрытие по `Escape`.
  3. Модалка: сохранить opener, перевести фокус внутрь, удержать Tab, вернуть фокус при закрытии; фон пометить `inert`.
  4. Добавить axe-тест (`axe.run(wrapper.element.ownerDocument)`) и пройти сценарий «открыть → выбрать → закрыть» только с клавиатуры.
- Критерий готовности:
  - [ ] axe даёт 0 violations для модалки и дропдауна.
  - [ ] Tab не выходит за пределы панели, `Escape` возвращает фокус на кнопку-открывашку.
  - [ ] Сценарий выполняется без мыши.

**Вопросы для самопроверки.**

1. **Базовый.** Почему `<button>` лучше `role="button"` на `div`?
   <details><summary>Ответ</summary>

   Нативный `<button>` бесплатно получает фокус по Tab, активацию по Enter и Space, роль и озвучивание. `role="button"` меняет только представление для скринридера: фокус, клавиатуру и поведение приходится реализовывать вручную, и любая пропущенная деталь ломает доступность.
   </details>

2. **Средний.** Чем `aria-hidden` на фоне модалки хуже `inert`?
   <details><summary>Ответ</summary>

   `aria-hidden` убирает элемент из дерева доступности, но не запрещает фокус: Tab уходит в «скрытые» кнопки, и скринридер теряет активный элемент. `inert` блокирует и фокус, и клики, и доступность — фон остаётся в DOM, но взаимодействовать с ним нельзя.
   </details>

3. **Сложный.** Как `<Teleport>` ломает порядок Tab и что делать?
   <details><summary>Ответ</summary>

   Teleport переносит разметку в конец `<body>`, а Tab идёт по DOM, а не по дереву компонентов: модалка оказывается после всего содержимого страницы, хотя логически открыта «сейчас». Поэтому фокус переводят внутрь программно, удерживают Tab в панели и возвращают на opener, а не полагаются на естественный порядок.
   </details>

## Связанное

- [[Teleport (Components)]] — как Teleport меняет DOM и порядок фокуса.
- [[Forms & Validation (VeeValidate, FormKit, Zod)]] — `aria-invalid` и `aria-describedby` в формах.
- [[Component Testing]] — где запускать axe-проверки компонентов.
- [[E2E Testing (Playwright, Cypress)]] — `@axe-core/playwright` в сквозных тестах.
- [[ESLint (eslint-plugin-vue) & Prettier]] — подключение a11y-правил.
