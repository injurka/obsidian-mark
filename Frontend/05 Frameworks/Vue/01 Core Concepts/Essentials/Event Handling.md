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

# Обработка событий

`v-on` (сокращённо `@`) подписывает элемент или компонент на событие и вызывает обработчик. Vue не изобретает событийную модель: в DOM-элементах это нативный `addEventListener`, у компонентов — объявленные эмиты. Директива лишь нормализует имена, кеширует обработчики и даёт модификаторы.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Базовый синтаксис

```vue
<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
const name = ref('Vue')

function greet(event: MouseEvent) {
  // event — нативный DOM Event
  console.log('clicked', (event.target as HTMLElement).tagName)
}
</script>

<template>
  <!-- method handler: передаётся ссылка на функцию -->
  <button @click="greet">Привет</button>

  <!-- inline-выражение: вычисляется при событии -->
  <button @click="count++">Счёт: {{ count }}</button>

  <!-- inline-вызов с аргументом -->
  <button @click="name = 'Vue ' + count">Переименовать</button>
</template>
```

`v-on:click` и `@click` эквивалентны. Имя события чувствительно к регистру в строковых шаблонах: `@myEvent` не сработает для `my-event`, используйте kebab-case.

Схема: путь одного события — от действия пользователя до записи в состояние и повторного рендера.

```mermaid
sequenceDiagram
  participant U as Юзер
  participant D as DOM
  participant V as Vue
  participant S as State
  U->>D: клик или ввод
  D->>V: браузер: dispatchEvent
  V->>V: инвокер: модификаторы
  V->>V: обработчик с event
  V->>S: запись в ref
  S-->>V: trigger
  V-->>D: patch DOM
```

## Inline vs method

| | Inline | Method |
|---|---|---|
| Что передаётся | Выражение/вызов | Ссылка на функцию |
| `$event` | Доступен явно | Приходит первым аргументом |
| Пересоздание | Новое выражение на каждый рендер | Ссылка стабильна, лишних перерисовок нет |
| Где уместно | Одна строка: `count++`, `open = false` | Любая логика, тесты, переиспользование |

```vue
<template>
  <!-- inline: удобно для тривиального -->
  <button @click="isOpen = !isOpen">Toggle</button>
  <!-- method: функция объявлена в setup и переиспользуется -->
  <button @click="toggle">Toggle</button>
</template>
```

На практике Vue кеширует inline-обработчики (cacheHandlers компилятора) и не пересоздаёт их каждый рендер, но выносить логику в функции всё равно стоит: её видно в DevTools, можно протестировать и переиспользовать.

## $event

В inline-выражении нативное событие доступно как `$event`. Если нужен и аргумент, и событие — передайте `$event` последним:

```vue
<script setup lang="ts">
function submit(id: number, event: SubmitEvent) {
  event.preventDefault() // или модификатор .prevent
  console.log('submit', id)
}
</script>

<template>
  <!-- $event обязателен: без него Vue передаст только id -->
  <form @submit="submit(1, $event)">...</form>

  <!-- нативный объект события в inline -->
  <input @input="query = ($event.target as HTMLInputElement).value" />
</template>
```

> [!warning] В inline-обработчике `$event` — это **нативное** событие. Если `@click` повешен на компонент, который объявил `emits: ['click']`, `$event` будет payload эмита, а не `MouseEvent`.

## Несколько обработчиков

Через запятую в inline-выражении или объектом `v-on`:

```vue
<template>
  <!-- два вызова в одном выражении -->
  <button @click="save(); close()">Сохранить и закрыть</button>
</template>
```

Объектный вариант `v-on="{ click: onClick, mouseenter: onEnter }"` удобен для динамического набора событий, но не поддерживает модификаторы и плохо читается.

## Модификаторы событий

| Модификатор | Что делает | Эквивалент |
|---|---|---|
| `.stop` | Останавливает всплытие | `event.stopPropagation()` |
| `.prevent` | Отменяет действие по умолчанию | `event.preventDefault()` |
| `.self` | Только если `event.target === event.currentTarget` | проверка вручную |
| `.capture` | Слушатель в фазе перехвата | `addEventListener(..., true)` |
| `.once` | Не более одного вызова | `{ once: true }` |
| `.passive` | Обещает не вызывать `preventDefault` | `{ passive: true }` |

```vue
<template>
  <a @click.stop.prevent="onLink">Не переходить и не всплывать</a>
  <form @submit.prevent="onSubmit">...</form>
  <div @click.self="close">Закрыть только по клику на фон</div>
  <div @scroll.passive="onScroll">Плавный скролл</div>
</template>
```

**Порядок модификаторов важен** — код генерируется в том же порядке:

```vue
<!-- предотвращает default у самого элемента и у детей -->
<a @click.prevent.self="handler"></a>
<!-- предотвращает default только когда target === currentTarget -->
<a @click.self.prevent="handler"></a>
```

> [!danger] Не комбинируйте `.passive` с `.prevent`: `.passive` явно сообщает браузеру, что `preventDefault` не будет вызван. Браузер напечатает предупреждение, а отмена не сработает.

## Клавиатурные и системные модификаторы

```vue
<template>
  <!-- алиасы: .enter .tab .delete .esc .space .up .down .left .right -->
  <input @keyup.enter="submit" @keyup.esc="cancel" />

  <!-- любое значение KeyboardEvent.key в kebab-case -->
  <input @keyup.page-down="nextPage" @keydown.arrow-up="moveUp" />

  <!-- системные клавиши -->
  <input @keyup.alt.enter="clear" />
  <button @click.ctrl="onCtrlClick">Ctrl+Click</button>

  <!-- точная комбинация: только Ctrl, без Alt/Shift/Meta -->
  <button @click.ctrl.exact="onExact">Только Ctrl</button>
  <button @click.exact="onPlain">Без модификаторов</button>
</template>
```

Особенности:

- `.left` / `.right` / `.middle` — модификаторы **кнопки мыши** (main / secondary / auxiliary), а `.up` / `.down` / `.left` / `.right` — клавиатурные алиасы. Для стрелок надёжнее писать `.arrow-left`, чтобы не путать с мышью.
- Системные модификаторы для `keyup` срабатывают только если клавиша-модификатор ещё зажата в момент события.
- `.exact` относится только к системным модификаторам (`ctrl`, `alt`, `shift`, `meta`), но не к обычным клавишам.

## Типизация обработчиков в TypeScript

Шаблон типизируется автоматически: `@click` на `<button>` даёт `MouseEvent`, `@keydown` — `KeyboardEvent`, `@submit` на форме — `SubmitEvent`.

```vue
<script setup lang="ts">
import { ref } from 'vue'

const query = ref('')

// Явная типизация — когда обработчик вынесен и переиспользуется
function onInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') query.value = ''
  if (event.key === 'Enter' && !event.isComposing) void submit()
}
</script>

<template>
  <input :value="query" @input="onInput" @keydown="onKeydown" />
</template>
```

Для компонентов тип обработчика выводится из `defineEmits`:

```vue
<!-- Child.vue -->
<script setup lang="ts">
const emit = defineEmits<{
  select: [id: number]
  close: []
}>()
</script>

<template>
  <button @click="emit('select', 42)">Выбрать</button>
</template>
```

```vue
<!-- Parent.vue: payload типизирован как number -->
<Child @select="(id) => console.log(id.toFixed())" @close="visible = false" />
```

Если обработчик принимает `Event`, а нужен `MouseEvent`, не используйте `as any` — сузьте тип через `instanceof` или приведите `event as MouseEvent` осознанно. Для `event.target` всегда проверяйте `instanceof HTMLElement`: target может быть текстовым узлом или `null`.

## Практика

**Упражнение.** Собрать `CommandPalette.vue` — палитру команд с горячими клавишами, оверлеем и кнопкой, которая срабатывает один раз. 30–40 минут.

- **Шаги:**
    1. Повесь `@keydown.esc` (закрыть) и `@keydown.enter` (запустить выбранную команду). В обработчике Enter добавь проверку `event.isComposing`, чтобы отправка не срабатывала в середине IME-композиции.
    2. Сделай оверлей с `@click.self="close"`: клик по содержимому не закрывает, клик по фону закрывает. Убери `.self` и проверь, что клик по вложенному элементу теперь закрывает палитру из-за всплытия.
    3. На ссылке «Справка» сравни `@click.prevent.self` и `@click.self.prevent`: кликни по вложенному `<span>` и по самой ссылке, отметь, где preventDefault сработал.
    4. Вынеси запуск в `openCommand(id, event)`. Вызови из шаблона `openCommand(1, $event)` и без `$event` — во втором случае второй аргумент undefined.
    5. Поставь `@click.once` на кнопку «Отправить», вынеся логику в метод. Второй клик не должен ничего делать.

- **Критерий готовности:**
    - Клик по тексту внутри палитры не закрывает её, клик по фону — закрывает.
    - Enter во время активной IME-композиции не запускает команду.
    - Второй клик по кнопке с `.once` не вызывает обработчик (проверено логом).

**Вопросы для самопроверки.**

1. Чем `@click="save"` отличается от `@click="save()"`?
   <details><summary>Ответ</summary>В первом случае передаётся ссылка на функцию, и Vue вызовет её с нативным событием первым аргументом. Во втором — inline-выражение: функция вызывается без аргументов, событие в неё не попадает.</details>
2. Почему `.passive` и `.prevent` нельзя комбинировать?
   <details><summary>Ответ</summary>passive — обещание браузеру, что preventDefault вызываться не будет; на этом обещании строится оптимизация скролла. Браузер проигнорирует отмену и напишет предупреждение в консоль.</details>
3. Что придёт в `$event`, если `@click` повешен на компонент, объявивший `emits: ['click']`?
   <details><summary>Ответ</summary>Payload эмита, а не MouseEvent: для компонента v-on подписывается на объявленное событие, а не на DOM. Нативное событие доступно только на нативных элементах или через отдельный эмит.</details>

## Связанное

[[Conditional Rendering]] · [[Form Input Bindings & v-model]] · [[Component Events & Emits]] · [[Arguments & Modifiers]] · [[Built-in Directives]]
