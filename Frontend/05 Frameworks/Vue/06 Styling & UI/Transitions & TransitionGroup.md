---
type: note
tags:
  - vue/styling
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Transitions & TransitionGroup

`<Transition>` и `<TransitionGroup>` — встроенные компоненты Vue, которые навешивают CSS-классы (или вызывают JS-хуки) в моменты появления, исчезновения и перемещения элементов. Сами они ничего не анимируют: анимация остаётся в CSS или в JS, Vue управляет только таймингом.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). Оба компонента стабильны с Vue 3.0, набор классов и пропсов не менялся.

Схема: фазы enter и leave — какие классы висят на элементе в каждый момент и что двигает переход дальше.

```mermaid
stateDiagram-v2
  state "enter-from, до вставки" as EF
  state "enter-active, идёт переход" as EA
  state "enter-to, конечное состояние" as ET
  state "Покой в DOM" as Idle
  state "leave-from и leave-active" as LF
  state "leave-to, конечное состояние" as LT
  [*] --> EF: v-if стал true
  EF --> EA: вставка в DOM
  EA --> ET: следующий кадр
  ET --> Idle: transitionend
  Idle --> LF: v-if стал false
  LF --> LT: следующий кадр
  LT --> [*]: transitionend и удаление
```

## Что запускает `<Transition>`

`v-if`, `v-show`, смена `<component :is>`, смена `:key` на элементе.

```vue
<script setup lang="ts">
import { ref } from 'vue'

const show = ref(false)
</script>

<template>
  <button @click="show = !show">Переключить</button>

  <Transition name="fade">
    <p v-if="show">привет</p>
  </Transition>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
```

> [!warning] `<Transition>` принимает ровно один корневой узел. Если это компонент — у него тоже должен быть один корень, иначе transition молча не сработает.

## Пропсы

| Проп | Тип | По умолчанию | Зачем |
|---|---|---|---|
| `name` | `string` | `"v"` | префикс классов: `fade-enter-from` |
| `css` | `boolean` | `true` | `false` — только JS-хуки, без классов |
| `type` | `'transition' \| 'animation'` | авто | что ждать, если на элементе и то и другое |
| `duration` | `number \| { enter, leave }` | авто | явная длительность в мс |
| `mode` | `'out-in' \| 'in-out' \| 'default'` | одновременно | порядок leave/enter |
| `appear` | `boolean` | `false` | анимировать первый рендер |
| `enter-from-class` и др. | `string` | — | свои имена классов (kebab-case) |

`type` нужен, когда на элементе одновременно CSS-переход и CSS-анимация: без него Vue берёт тот, что дольше, и может промахнуться.

## Шесть классов

| Фаза | Класс | Когда добавляется | Когда снимается |
|---|---|---|---|
| enter | `v-enter-from` | до вставки в DOM | через кадр после вставки |
| enter | `v-enter-active` | до вставки в DOM | по завершении |
| enter | `v-enter-to` | через кадр после вставки | по завершении |
| leave | `v-leave-from` | сразу при уходе | через кадр |
| leave | `v-leave-active` | сразу при уходе | по завершении |
| leave | `v-leave-to` | через кадр после начала | по завершении |

Правило: начальное и конечное состояние — в `-from`/`-to`, длительность и easing — в `-active`. Разные кривые для входа и выхода задаются отдельно в `enter-active` и `leave-active`.

## `mode`: очередность

По умолчанию уходящий и приходящий элементы живут в DOM одновременно. Для абсолютно позиционированных слоёв это нормально, для потоковых — нет: оба занимают место и вёрстка прыгает.

```vue
<!-- ❌ одновременно: два блока в потоке, высота скачет -->
<Transition name="fade">
  <component :is="view" />
</Transition>

<!-- ✅ сначала уходит старый, потом приходит новый -->
<Transition name="fade" mode="out-in">
  <component :is="view" />
</Transition>
```

`mode="in-out"` — наоборот: новый появляется, пока старый уходит. Нужен для перекрывающихся панелей.

## JS-хуки

| Событие | Аргументы | Когда |
|---|---|---|
| `@before-enter` | `el` | до вставки: ставим начальное состояние |
| `@enter` | `el, done` | через кадр после вставки: запускаем анимацию |
| `@after-enter` | `el` | анимация завершена |
| `@enter-cancelled` | `el` | появление прервано |
| `@before-leave` | `el` | перед уходом |
| `@leave` | `el, done` | запуск анимации ухода |
| `@after-leave` | `el` | элемент удалён из DOM |
| `@leave-cancelled` | `el` | только для `v-show` |
| `@before-appear` / `@appear` / `@after-appear` | `el`, `el, done` | первый рендер с `appear` |

`done` сообщает Vue, что анимация закончилась. Без него (при `:css="false"`) Vue будет ждать `transitionend`, которого не будет.

```ts
import { gsap } from 'gsap'

function onEnter(el: Element, done: () => void) {
  gsap.fromTo(el, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, onComplete: done })
}

function onLeave(el: Element, done: () => void) {
  gsap.to(el, { opacity: 0, y: -8, duration: 0.2, onComplete: done })
}
```

## `<TransitionGroup>`

Для списков: анимирует вставку, удаление и перемещение элементов.

```vue
<script setup lang="ts">
import { ref } from 'vue'

interface Task { id: number; text: string }

const items = ref<Task[]>([
  { id: 1, text: 'Первая' },
  { id: 2, text: 'Вторая' },
])

function shuffle() {
  items.value = [...items.value].sort(() => Math.random() - 0.5)
}
</script>

<template>
  <button @click="shuffle">Перемешать</button>

  <TransitionGroup name="list" tag="ul">
    <li v-for="item in items" :key="item.id">{{ item.text }}</li>
  </TransitionGroup>
</template>

<style scoped>
.list-move,
.list-enter-active,
.list-leave-active {
  transition: all 0.35s ease;
}

.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: translateX(24px);
}

/* уходящий элемент вырывается из потока, чтобы соседи пересчитались */
.list-leave-active {
  position: absolute;
}
</style>
```

Отличия от `<Transition>`:

- `tag` задаёт элемент-обёртку, без него рендерится фрагмент;
- `mode` недоступен — элементы не взаимоисключающие;
- каждый ребёнок **обязан** иметь уникальный `key`;
- CSS-классы навешиваются на элементы списка, а не на контейнер;
- есть `move-class` для переопределения класса перемещения.

### FLIP

Vue запоминает позиции детей до обновления, после обновления навешивает `*-move` с `transform: translate(...)` на старую позицию и снимает его — браузер дорисовывает переход. Условия: `transform` должен быть анимируемым (правило в `-move`), а уходящие элементы не должны занимать место (`position: absolute` в `-leave-active`).

### Таблица как группа

`tag` работает и внутри таблицы: `<TransitionGroup tag="tbody" name="row">` с `<tr v-for="row in rows" :key="row.id">` внутри — строки анимируются при сортировке и удалении.

### Каскад (stagger)

CSS-задержку по индексу не задать: передайте индекс в `:data-index="i"`, включите `:css="false"` и в `@enter` считайте `delay = index * 0.05`, вызывая `done` по завершении твина.

## Интеграция с `<RouterView>`

```vue
<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition :name="(route.meta.transition as string) ?? 'fade'" mode="out-in">
      <KeepAlive :max="5">
        <component :is="Component" :key="route.path" />
      </KeepAlive>
    </Transition>
  </RouterView>
</template>
```

- `:key="route.path"` обязателен, иначе при переходе между одним компонентом с разными параметрами transition не запустится.
- Порядок — `Transition` → `KeepAlive` → компонент; при обратном порядке кэшированные виды не анимируются.
- Для ленивых маршрутов между `leave` и `enter` будет пауза на загрузку чанка: с `mode="out-in"` экран на это время пустой.

## `prefers-reduced-motion`

Движение обязано отключаться для тех, у кого оно выключено в системе.

```css
@media (prefers-reduced-motion: reduce) {
  .fade-enter-active,
  .fade-leave-active,
  .list-move {
    transition-duration: 0.001ms !important;
  }

  .list-enter-from,
  .list-leave-to {
    transform: none;
  }
}
```

`0.001ms` вместо `none` — специально: Vue определяет длительность по вычисленному стилю и ждёт `transitionend`. При нулевой длительности переход завершится на следующем кадре, но событие придёт, и элемент не зависнет в DOM.

Для JS-анимаций проверяйте настройку явно:

```ts
import { usePreferredReducedMotion } from '@vueuse/core'

const reduced = usePreferredReducedMotion() // 'reduce' | 'no-preference'
```

## Подводные камни

- Transition не сработает, если меняется только текст внутри: меняйте `key`.
- `height: auto` не анимируется — берите `grid-template-rows: 0fr → 1fr` или FLIP.
- Быстрые переключения накапливают GSAP-твины: гасите их через `gsap.killTweensOf(el)`.
- В in-DOM шаблонах компонент пишется как `<transition-group>`.

## Практика

**Упражнение.** Сделай анимированный список задач: добавление, удаление и перемешивание без скачков вёрстки. — 25–35 минут.

**Шаги:**
1. Оберни `v-for` в `<TransitionGroup name="list" tag="ul">`, каждому `<li>` дай стабильный `:key="task.id"`.
2. Задай `list-enter-active`, `list-leave-active`, `list-move` с `transition: all .3s ease`, а `enter-from`/`leave-to` — opacity и translateX.
3. Добавь `position: absolute` для `list-leave-active`, чтобы уходящий элемент не занимал место, и проверь FLIP при перемешивании.
4. Подключи кнопки «Добавить», «Удалить», «Перемешать» и проверь, что переходы не запускаются на первом рендере без `appear`.
5. Оберни анимации в `@media (prefers-reduced-motion: reduce)` и оставь мгновенное появление и исчезновение.

**Критерий готовности:**
- При перемешивании элементы плавно двигаются через `transform`, а не прыгают.
- Удалённый элемент не сдвигает соседей в момент ухода.
- При `prefers-reduced-motion: reduce` анимация отключается.

**Вопросы для самопроверки.**
1. **Базовый.** Какие шесть классов навешивает `<Transition>` и где задают длительность?
   <details><summary>Ответ</summary>`v-enter-from`, `v-enter-active`, `v-enter-to` и `v-leave-from`, `v-leave-active`, `v-leave-to`. Начальное и конечное состояние задают в `-from`/`-to`, длительность и easing — в `-active`.</details>
2. **Средний.** Зачем `mode="out-in"` и когда он не нужен?
   <details><summary>Ответ</summary>Он сначала уводит старый элемент и только потом вводит новый, чтобы потоковые блоки не прыгали по высоте. Для абсолютно позиционированных слоёв можно оставить одновременный режим по умолчанию.</details>
3. **Продвинутый.** Почему FLIP не сработает без `position: absolute` на `-leave-active`?
   <details><summary>Ответ</summary>Уходящий элемент остаётся в потоке и продолжает занимать место, поэтому соседи не меняют позицию и анимировать перемещение нечего. Кроме того, правило `-move` должно задавать анимируемый `transform`.</details>

## Связанное

- [[Animation Libraries (VueUse Motion, GSAP)]]
- [[CSS Features (Scoped, Modules, :deep, :slotted)]]
- [[Vue Router 5]]
- [[Accessibility (a11y) & vue-a11y]]
- [[KeepAlive]]
