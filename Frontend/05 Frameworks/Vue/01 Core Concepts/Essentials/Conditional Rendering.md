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

# Условный рендеринг: v-if, v-else-if, v-else, v-show

Условный рендеринг решает, попадут ли узлы в DOM вообще (`v-if`) или останутся в DOM и будут скрыты через CSS (`v-show`). Выбор директивы — это не вопрос вкуса: он определяет стоимость первого рендера, стоимость переключения и судьбу локального состояния внутри блока.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## v-if / v-else-if / v-else

`v-if` принимает любое выражение и приводит его к boolean. Ветки `v-else-if` и `v-else` должны идти **сразу** за элементом с `v-if`/`v-else-if` — комментарий или другой тег между ними ломает цепочку (Vue выдаст ошибку компиляции «v-else/v-else-if has no adjacent v-if»).

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'

type Status = 'idle' | 'loading' | 'error' | 'ready'

const status = ref<Status>('idle')
const error = ref<string | null>(null)

const label = computed(() => {
  switch (status.value) {
    case 'idle': return 'Ожидание'
    case 'loading': return 'Загрузка…'
    case 'error': return 'Ошибка'
    case 'ready': return 'Готово'
  }
})
</script>

<template>
  <div v-if="status === 'loading'" class="spinner">Загрузка…</div>
  <div v-else-if="status === 'error'" class="error">{{ error }}</div>
  <div v-else-if="status === 'ready'" class="ok">{{ label }}</div>
  <div v-else class="idle">Нет данных</div>
</template>
```

Переключение `v-if` **уничтожает** элемент и всё поддерево: компоненты проходят `unmount`, локальный `ref`, скролл, состояние `<input>` и кеши `KeepAlive`-потомков теряются. Обратное включение создаёт всё заново и заново вызывает `onMounted`.

## Группировка через `<template>`

`<template>` — невидимая обёртка: она не создаёт DOM-узел, но позволяет повесить одно условие на несколько элементов. Это единственный корректный способ применить `v-if` к группе без лишнего `<div>`.

```vue
<template>
  <template v-if="user">
    <Avatar :src="user.avatar" />
    <h2>{{ user.name }}</h2>
    <UserActions :user="user" />
  </template>
  <p v-else>Пользователь не авторизован</p>
</template>
```

> [!warning] `v-show` не работает на `<template>` и не поддерживает `v-else` — у него нет узла, на который можно повесить `display: none`.

## v-show

`v-show` всегда рендерит элемент и переключает только инлайновый `display`. Если исходное значение `display` было задано в CSS (например, `flex`), Vue запоминает его и восстанавливает при показе.

```vue
<template>
  <section v-show="isOpen" class="panel">
    <slot />
  </section>
</template>
```

Следствия:

- элемент и все его потомки существуют в DOM с первого рендера — обработчики, рефы и дочерние компоненты живут постоянно;
- `v-show` не удаляет узел, поэтому transition-хуки `v-if` (`@leave`) для него не срабатывают, работает отдельная ветка `Transition` для `v-show`;
- в SSR `v-show` отдаёт разметку со `style="display:none"` — контент есть в HTML, но скрыт.

## v-if vs v-show

Схема: дерево выбора между `v-if` и `v-show` — от частоты переключения до судьбы локального состояния внутри блока.

```mermaid
flowchart TD
  A["Условие в шаблоне"] --> B{"Блок переключается часто?"}
  B -->|"нет"| C["v-if"]
  B -->|"да"| D{"Нужны v-else-if или v-else?"}
  D -->|"да"| C
  D -->|"нет"| E["v-show"]
  C --> F{"Веток несколько?"}
  F -->|"да"| G["цепочка v-if / v-else-if / v-else подряд"]
  F -->|"нет"| H["одиночный v-if"]
  C --> I["unmount поддерева: state, refs, скролл теряются"]
  E --> J["display: none без удаления из DOM"]
  J --> K["state, обработчики и подписки живут"]
```

| Критерий | `v-if` | `v-show` |
|---|---|---|
| Стоимость первого рендера | Ноль, если условие ложно | Полная: рендерится всегда |
| Стоимость переключения | Высокая: mount/unmount поддерева | Низкая: один инлайновый стиль |
| Состояние внутри блока | Теряется при скрытии | Сохраняется |
| `<template>` | Да | Нет |
| `v-else` / `v-else-if` | Да | Нет |
| Работает без DOM (SSR, тесты) | Да | Да, но контент в разметке |

Правило: **часто переключаем — `v-show`, редко или никогда после старта — `v-if`**. Вкладки, аккордеоны, поповеры, которые открывают десятки раз за сессию, обычно выгоднее держать на `v-show`; страницы ошибок, модалки с тяжёлым содержимым, блоки для неавторизованных — на `v-if`.

## Антипаттерн: v-if и v-for на одном элементе

В Vue 3 `v-if` имеет **более высокий приоритет**, чем `v-for`. Условие вычисляется до создания области видимости цикла, поэтому переменная итерации в нём недоступна.

```vue
<!-- ❌ item не определён: v-if выполняется раньше v-for -->
<li v-for="item in items" v-if="item.active" :key="item.id">
  {{ item.title }}
</li>
```

```vue
<!-- ✅ фильтрация данными, а не шаблоном -->
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ items: Item[] }>()
const activeItems = computed(() => props.items.filter((i) => i.active))
</script>

<template>
  <li v-for="item in activeItems" :key="item.id">{{ item.title }}</li>
</template>
```

Если условие не зависит от элемента (например, «показывать список только при `isVisible`»), выносите его на обёртку `<template>` или на родителя — так компилятор не будет пересобирать список зря:

```vue
<template>
  <ul v-if="isVisible">
    <li v-for="item in items" :key="item.id">{{ item.title }}</li>
  </ul>
</template>
```

Причина, по которой это важно: при `v-if` на том же узле, что и `v-for`, Vue вынужден на каждом обновлении заново обходить список и проверять условие для каждого элемента — плюс теряется стабильность `key`.

## key: принудительное пересоздание вместо переиспользования

Vue переиспользует узлы и экземпляры компонентов одного типа, если они стоят на одной позиции в дереве. Иногда это нежелательно: локальное состояние «прилипает» к новым данным.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import UserProfile from './UserProfile.vue'

const userId = ref(1)
</script>

<template>
  <!-- ❌ при смене userId компонент останется тем же:
       его внутренний state (форма, скролл, загруженные данные) не сбросится -->
  <UserProfile :user-id="userId" />

  <!-- ✅ key по identity заставляет Vue уничтожить старый экземпляр и создать новый -->
  <UserProfile :user-id="userId" :key="userId" />
</template>
```

Тот же приём — для переключения «логин / регистрация», если обе формы реализованы одним компонентом с пропом `mode`: без `:key="mode"` введённый текст переедет из одной формы в другую.

`key` не бесплатен: каждый новый key — это полный unmount/mount, потеря `KeepAlive`-кеша и повторный запрос данных. Ставьте его осознанно, а не «на всякий случай».

## Частые ошибки

- **Тяжёлое условие в шаблоне.** `v-if="items.filter(...).length > 0"` пересчитывается на каждом рендере. Вынесите в `computed`.
- **`v-if` на компоненте с `v-model`.** Значение модели живёт в родителе, но внутреннее состояние компонента (фокус, черновик) исчезнет при скрытии.
- **`v-show` для блоков, которые почти всегда скрыты.** Вы платите за рендер и за подписки всех потомков, хотя пользователь их не видит.
- **`v-if` внутри `Transition`.** Директива должна быть на дочернем элементе внутри `<Transition>`, иначе анимация не сработает.
- **Ожидание, что `v-if` «очистит» данные.** Он очищает DOM и экземпляры, но не стор и не кеши вне дерева.

## Связанное

[[List Rendering & key]] · [[Event Handling]] · [[Template Syntax & Data Binding]] · [[Built-in Directives]] · [[Transitions & TransitionGroup]]
