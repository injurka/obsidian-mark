---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vue Testing Library

Vue Testing Library — обёртка над VTU, которая заставляет тест общаться с компонентом так же, как это делает пользователь: искать по роли, подписи и тексту, кликать и печатать, а не дёргать `wrapper.vm`. Внутренности компонента намеренно недоступны.

> [!info] Актуально на декабрь 2026: `@testing-library/vue` 8.1.0, `@testing-library/user-event` 14.6.15, `@testing-library/jest-dom` 8.0.0. Работает поверх Vue 3 и VTU 2.6.

Схема: тест на VTL — запрос по роли, действие пользователя и ассершен по доступному DOM.

```mermaid
flowchart TD
  Render["render(Component)"] --> Query["Запрос по приоритету: getByRole, getByLabelText, getByText"]
  Query --> Found{"Найдено?"}
  Found -->|"нет"| Fail["Понятная ошибка с деревом ролей"]
  Found -->|"да"| User["user-event: setup, click, type, keyboard"]
  User --> Tick["await: очередь событий и обновление DOM"]
  Tick --> Assert["jest-dom: toBeInTheDocument, toHaveAccessibleName"]
```

## Философия

Три принципа, из которых следует всё остальное:

1. **Тест похож на использование.** Если пользователь не может найти кнопку по тексту, значит, кнопка плохо названа — а не тест плохой.
2. **Запросы отражают доступность.** `getByRole('button', { name: 'Сохранить' })` требует, чтобы у кнопки было доступное имя. Тест падает ровно тогда, когда сломается скринридер.
3. **Реализация — не контракт.** VTL не отдаёт `wrapper.vm` и не позволяет ассертить приватное состояние; остаётся DOM и события.

## Установка и настройка

```bash
npm i -D @testing-library/vue @testing-library/user-event @testing-library/jest-dom
```

```ts
// tests/setup.ts
import '@testing-library/jest-dom/vitest'
```

Матчеры `toBeInTheDocument`, `toHaveTextContent`, `toHaveAccessibleName` подключаются к `expect` из Vitest. Автоочистка DOM у VTL работает через `afterEach`, который регистрируется при импорте, — при `globals: false` вызовите `cleanup()` в своём `afterEach` сами.

## Запросы

Приоритет — от самого «пользовательского» к самому техническому:

| Приоритет | Запрос | Когда |
|---|---|---|
| 1 | `getByRole('button', { name })` | всё интерактивное: кнопки, ссылки, поля, чекбоксы |
| 2 | `getByLabelText('E-mail')` | поля формы со связанным `<label>` |
| 3 | `getByPlaceholderText` | только если подписи нет (и это уже запах) |
| 4 | `getByText` | статичный текст, заголовки, сообщения |
| 5 | `getByDisplayValue` | текущее значение поля |
| 6 | `getByTestId` | последний довод: сложная разметка без семантики |

Варианты по поведению:

| Префикс | Нет элемента | Есть несколько | Асинхронность |
|---|---|---|---|
| `getBy` | бросает | бросает | нет |
| `queryBy` | `null` | бросает | нет |
| `findBy` | reject через таймаут | бросает | да, `await` |

`queryBy` нужен ровно для одного случая — проверить отсутствие: `expect(screen.queryByRole('alert')).not.toBeInTheDocument()`. Для присутствия всегда `getBy`.

```ts
import { render, screen, within } from '@testing-library/vue'

render(Cart)
const list = screen.getByRole('list', { name: 'Товары' })
const rows = within(list).getAllByRole('listitem')
expect(rows).toHaveLength(3)
```

`within` ограничивает поиск поддеревом — так селекторы не ловят одноимённые элементы из соседних блоков.

## user-event против fireEvent

`fireEvent` — низкоуровневый вызов одного DOM-события. `user-event` воспроизводит последовательность, которую генерирует браузер: фокус, `keydown`, `beforeinput`, `input`, `keyup`, проверку на `disabled` и `readonly`.

```ts
import userEvent from '@testing-library/user-event'

const user = userEvent.setup() // один раз на тест

await user.type(screen.getByLabelText('E-mail'), 'dev@example.com')
await user.click(screen.getByRole('button', { name: 'Отправить' }))
await user.keyboard('{Enter}')
await user.tab()
```

`setup()` подменяет `document`-события и учитывает задержки; без него `userEvent.type` работает в «быстром» режиме и хуже ловит баги с фокусом. `fireEvent` оставьте для случаев, когда нужно послать ровно одно событие (`fireEvent.scroll`, `fireEvent.drop`).

## Отличия от VTU

| | Vue Testing Library | VTU |
|---|---|---|
| Поиск | по роли, подписи, тексту | CSS-селектор, компонент |
| Доступ к экземпляру | нет | `wrapper.vm` |
| События | `user-event` (серия событий) | `trigger` (одно событие) |
| Пропсы | `render(Comp, { props })`, `rerender({ props })` | `props`, `setProps` |
| Стабы | `global.stubs` | `global.stubs`, `shallowMount` |
| Emitted | есть — `render(Component).emitted()` | есть, с более богатой типизацией |
| Сообщения об ошибке | печатает доступное дерево ролей | печатает HTML |
| Философия | поведение и доступность | контроль над деревом и состоянием |

## Когда VTU уместнее

VTL не заменяет VTU целиком. VTU берите, когда:

- нужно проверить **аргументы события** (`emitted('select')` с точным payload) — хотя базово это умеет и VTL;
- компонент — библиотечный и его контракт включает `defineExpose` (`focus()`, `scrollTo()`);
- нужен `shallowMount`/стабы для тяжёлого дерева;
- тестируется `provide/inject`, `Teleport`, `transition` или точная структура разметки;
- пишете тесты на сам UI-kit, где важны классы и слоты, а не пользовательский сценарий.

> [!tip] Практичная комбинация: VTL — по умолчанию для продуктовых компонентов и форм, VTU — точечно для библиотечных и «низкоуровневых» проверок. Обе библиотеки живут в одном проекте без конфликтов.

## Доступность как побочный эффект

Запрос по роли — это бесплатный a11y-тест. Если `getByRole('button', { name: 'Закрыть' })` не находит кнопку, вероятная причина — `<div @click>` вместо `<button>`, иконка без `aria-label` или `aria-hidden` на тексте. Такие падения не «чинят тест», а чинят разметку.

```vue
<!-- ❌ ноль доступного имени: скринридер прочитает «button» -->
<button @click="close"><svg /></button>

<!-- ✅ имя есть, и тест его найдёт -->
<button aria-label="Закрыть" @click="close"><svg aria-hidden="true" /></button>
```

## Пример формы

```vue
<!-- src/components/SubscribeForm.vue -->
<script setup lang="ts">
import { reactive, ref } from 'vue'

const emit = defineEmits<{ submit: [payload: { email: string }] }>()

const form = reactive({ email: '' })
const error = ref('')

function onSubmit() {
  if (!form.email.includes('@')) {
    error.value = 'Введите e-mail'
    return
  }
  error.value = ''
  emit('submit', { email: form.email })
}
</script>

<template>
  <form novalidate @submit.prevent="onSubmit">
    <label for="email">E-mail</label>
    <input
      id="email"
      v-model="form.email"
      type="email"
      :aria-invalid="Boolean(error)"
      :aria-describedby="error ? 'email-error' : undefined"
    />
    <p v-if="error" id="email-error" role="alert">{{ error }}</p>
    <button type="submit">Отправить</button>
  </form>
</template>
```

```ts
// src/components/SubscribeForm.spec.ts
import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import SubscribeForm from './SubscribeForm.vue'

test('не сабмитит пустую форму и показывает ошибку', async () => {
  const user = userEvent.setup()
  const { emitted } = render(SubscribeForm)

  await user.click(screen.getByRole('button', { name: 'Отправить' }))

  expect(screen.getByRole('alert')).toHaveTextContent('Введите e-mail')
  expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true')
  expect(emitted().submit).toBeUndefined()
})

test('сабмитит валидный e-mail и убирает ошибку', async () => {
  const user = userEvent.setup()
  const { emitted } = render(SubscribeForm)

  const input = screen.getByLabelText('E-mail')
  await user.type(input, 'dev@example.com')
  await user.click(screen.getByRole('button', { name: 'Отправить' }))

  expect(emitted().submit?.[0]).toEqual([{ email: 'dev@example.com' }])
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
```

`render` возвращает `container`, `baseElement`, `html()`, `debug()`, `unmount()`, `rerender()` и `emitted()` — последний работает так же, как в VTU, но без доступа к экземпляру.

## Связанное

- [[Vue Test Utils (VTU)]]
- [[Component Testing]]
- [[Accessibility (a11y) & vue-a11y]]
- [[Forms & Validation (VeeValidate, FormKit, Zod)]]
- [[Testing Strategy]]
