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

# KeepAlive

`<KeepAlive>` — встроенный компонент, который не даёт уничтожить инстанс при переключении: вместо размонтирования он уходит в кэш и возвращается с сохранённым состоянием. Нужен для табов, многошаговых форм, списков с фильтрами и роутинга, где пользователь ждёт «вернуться туда, где был».

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Что именно кэшируется

```vue-html
<KeepAlive>
  <component :is="activeView" />
</KeepAlive>
```

Без обёртки при смене `activeView` старый инстанс размонтируется, и его локальный state (`ref`, `reactive`, прокрутка, введённый текст) теряется. С `KeepAlive` инстанс и его DOM-дерево остаются в памяти, а в документ подставляется при возврате.

Ограничения:

- у `<KeepAlive>` должен быть **ровно один** прямой дочерний компонент в каждый момент;
- работает с `v-if`/`v-else`, если ветки взаимоисключающие;
- это не кэш данных: сетевое состояние (запросы, стор) живёт по своим правилам.

## `include` / `exclude` / `max`

```vue-html
<!-- строка через запятую -->
<KeepAlive include="HomeView,ListView">
  <component :is="view" />
</KeepAlive>

<!-- регулярка и массив — только через v-bind -->
<KeepAlive :include="/^(Home|List)View$/">
  <component :is="view" />
</KeepAlive>
<KeepAlive :exclude="['CheckoutView']">
  <component :is="view" />
</KeepAlive>

<!-- лимит кэша -->
<KeepAlive :max="10">
  <component :is="view" />
</KeepAlive>
```

`include`/`exclude` сравниваются с опцией `name` компонента. В SFC с `<script setup>` имя выводится из имени файла (с 3.2.34), поэтому `HomeView.vue` матчится как `HomeView`. Если имя переопределено через `defineOptions({ name })` — матчинг идёт по нему.

| Prop | Тип | Поведение |
|---|---|---|
| `include` | `string \| RegExp \| (string \| RegExp)[]` | кэшировать только совпавшие |
| `exclude` | то же | не кэшировать совпавшие (приоритетнее `include`) |
| `max` | `number \| string` | лимит кэша, вытеснение по LRU |

`max` включает LRU: при переполнении уничтожается инстанс, к которому дольше всего не обращались. Это обязательный prop для «бесконечных» списков вкладок — иначе кэш растёт вместе с числом посещённых экранов.

## Ключи и кэш

Ключ кэша — `vnode.key`, а если его нет — тип компонента. Отсюда два следствия:

```vue-html
<!-- одна запись кэша: все записи списка делят состояние -->
<KeepAlive><component :is="DetailView" /></KeepAlive>

<!-- отдельная запись на каждую запись списка -->
<KeepAlive><component :is="DetailView" :key="record.id" /></KeepAlive>
```

- Один и тот же компонент с разными `key` — разные инстансы в кэше (и разное состояние).
- Один компонент без `key` — всегда один инстанс: данные предыдущей записи «прилипнут».
- Смена `key` создаёт новый инстанс, а предыдущий остаётся в кэше под своим ключом и занимает место до вытеснения по `max`.

Схема: путь инстанса через кэш — от фильтров `include`/`exclude` до вытеснения по `max`.

```mermaid
flowchart TD
  A["Смена дочернего компонента"] --> B{"Имя проходит include и не в exclude?"}
  B -->|"нет"| U["unmount: кэш не задействован"]
  B -->|"да"| K{"Запись с таким key уже в кэше?"}
  K -->|"да"| R["Достать инстанс: activated"]
  K -->|"нет"| M["deactivated у текущего, новый инстанс в кэш"]
  M --> L{"Размер кэша больше max?"}
  L -->|"да"| E["Вытеснить самую давнюю запись LRU"]
  L -->|"нет"| OK["Кэш в пределах лимита"]
  R --> T["DOM возвращается в документ, state сохранён"]
```

## `onActivated` / `onDeactivated`

```vue
<script setup lang="ts">
import { onActivated, onDeactivated, onMounted } from 'vue'

onMounted(() => console.log('только первый монтаж'))

onActivated(() => {
  // вызывается при первом монтировании и при каждом возврате из кэша
  startPolling()
})

onDeactivated(() => {
  // вызывается при уходе в кэш и при финальном unmount
  stopPolling()
})
</script>
```

| Событие | Обычный компонент | В `KeepAlive` |
|---|---|---|
| Первое появление | `mounted` | `mounted` + `activated` |
| Уход со сцены | `unmounted` | `deactivated` (инстанс жив) |
| Возврат | новый инстанс, `mounted` | `activated`, без `mounted` |
| Финальное уничтожение | `unmounted` | `unmounted` + `deactivated` |

Хуки срабатывают не только у кэшируемого компонента, но и у всех его потомков. Это же поведение в Options API — `activated` / `deactivated`.

## С `Transition` и `RouterView`

Порядок вложенности фиксирован: `<Transition>` снаружи, `<KeepAlive>` внутри — иначе анимация не увидит смену компонента.

```vue-html
<Transition name="fade" mode="out-in">
  <KeepAlive :include="['HomeView', 'ListView']">
    <component :is="view" />
  </KeepAlive>
</Transition>
```

Для роутера нужен слот-вариант `RouterView`, потому что `Component` — это и есть vnode компонента:

```vue
<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition name="fade" mode="out-in">
      <KeepAlive :include="['HomeView', 'ListView']" :max="5">
        <component :is="Component" :key="route.name" />
      </KeepAlive>
    </Transition>
  </RouterView>
</template>
```

`<router-view>` без слота тоже работает с `KeepAlive`, но тогда нельзя управлять `:key` и `include` по маршруту. Подробнее — [[Router Setup & createRouter]].

## Память и утечки

Кэшированный инстанс продолжает занимать память: DOM-узлы, реактивные объекты, замыкания, подписки. Три типичные утечки:

1. **`KeepAlive` без `max`** на динамических вкладках со списком id — кэш растёт бесконечно.
2. **Ватчеры и таймеры продолжают жить.** Эффекты `deactivated`-компонента не останавливаются: `watch`, `setInterval`, WebSocket-подписки работают, хотя компонента не видно. Останавливай их в `onDeactivated` и перезапускай в `onActivated`.
3. **Тяжёлые деревья.** Таблица на 10 000 строк в кэше — это 10 000 узлов DOM, которые никто не видит.

```ts
// пауза фоновой работы, пока экран в кэше
let timer: number | undefined
onActivated(() => { timer = window.setInterval(poll, 5000) })
onDeactivated(() => { window.clearInterval(timer) })
```

## Когда `KeepAlive` вреден

| Ситуация | Почему плохо | Что делать |
|---|---|---|
| Экран с одноразовым состоянием (чекаут, подтверждение) | старые данные вернутся при повторном входе | `:exclude`, либо не оборачивать |
| Форма, которая должна очищаться при выходе | пользователь увидит «черновик» прошлой сессии | сбрасывать в `onDeactivated` или новый `:key` |
| Компонент с тяжёлым DOM/графикой | память и утечки | `max`, `exclude`, либо пересоздавать |
| Компонент с активными подписками | таймеры и сокеты работают в фоне | пауза в `onDeactivated` |
| Компоненты внутри `v-for` без `key` | все элементы делят одно состояние | `:key` на каждой записи |
| Данные устаревают за секунды (котировки, чат) | пользователь видит старый снимок | рефетч в `onActivated` |

## Практика

**Упражнение.** Собрать `TabHost.vue` с тремя экранами (`ListPanel`, `DetailPanel`, `CheckoutPanel`), кэшем с лимитом и паузой фонового таймера. 35–40 минут.

- **Шаги:**
    1. Оберни `<component :is="view" />` в `<KeepAlive :max="2">`. Переключи List, Detail, Checkout и вернись в List — его состояние сброшено, потому что запись вытеснена по LRU.
    2. Задай `include` по именам SFC: убедись, что `CheckoutPanel` не кэшируется и его `onMounted` вызывается заново при каждом входе.
    3. В `ListPanel` положи `<input v-model="query">` и прокрути список: уйди на другой экран и вернись — текст и скролл на месте.
    4. Запускай `setInterval` с логом в `onActivated`, очищай в `onDeactivated`. Проверь, что пока экран в кэше, тиков в консоли нет.
    5. Оберни всё в `<Transition name="fade" mode="out-in">` снаружи `KeepAlive`, затем поменяй порядок вложенности и убедись, что анимация перестала работать.

- **Критерий готовности:**
    - При `max="2"` и трёх посещённых экранах возврат в List даёт пустой `query`.
    - В консоли нет тиков таймера, пока экран лежит в кэше.
    - `CheckoutPanel` при возврате монтируется заново, `ListPanel` проходит только через `activated`.

**Вопросы для самопроверки.**

1. Чем `onActivated` отличается от `onMounted` и когда вызывается `onDeactivated`?
   <details><summary>Ответ</summary>onMounted срабатывает один раз при создании экземпляра, onActivated — при первом появлении и при каждом возврате из кэша. onDeactivated вызывается при уходе в кэш и ещё раз при финальном unmount.</details>
2. Почему без `:key` в `v-for` все записи `DetailPanel` делят одно состояние?
   <details><summary>Ответ</summary>Ключ кэша — vnode.key, а если его нет, то тип компонента. Без key все записи дают один и тот же тип, поэтому в кэше одна запись и состояние предыдущей записи «прилипает» к следующей.</details>
3. Что произойдёт с кэшем, если менять `:key` у кэшируемого компонента на каждом переходе?
   <details><summary>Ответ</summary>Каждый новый key создаёт новый экземпляр, а предыдущий остаётся в кэше под своим ключом и занимает память. Без max такой кэш растёт с каждым переходом — это типичная утечка.</details>

## Связанное

- [[Dynamic Components]]
- [[Composition API Hooks]]
- [[Transitions & TransitionGroup]]
- [[Router Setup & createRouter]]
- [[Server-Side Lifecycle (SSR)]]
