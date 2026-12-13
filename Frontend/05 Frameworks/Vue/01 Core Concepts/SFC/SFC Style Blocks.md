---
type: note
tags:
  - vue/core
  - vue/core/sfc
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Блоки стилей в SFC

`<style>` в однофайловом компоненте — полноценный CSS-блок, который компилятор SFC обрабатывает: добавляет scope-атрибуты, хеширует имена для CSS-модулей, подставляет CSS-переменные из состояния. Один компонент может содержать несколько блоков с разными режимами изоляции.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

Схема: четыре режима `<style>` и что каждый делает с селекторами — от глобального CSS до CSS-переменных из состояния.

```mermaid
flowchart LR
    S["блок style"] --> G["без атрибута: глобальный CSS"]
    S --> SC["scoped: data-v-hash на элементах"]
    S --> M["module: хешированные имена классов"]
    S --> VB["v-bind: CSS-переменная через useCssVars"]
    SC --> D1[":deep() достаёт внутрь дочернего"]
    SC --> D2[":slotted() стилизует контент слота"]
    SC --> D3[":global() выходит из scoped"]
    M --> U["useCssModule() или this.$style"]
```

## Обычный блок

```vue
<style>
/* глобально: попадёт в общий CSS без изменений */
.card {
  display: grid;
}
</style>
```

Без атрибутов стиль глобальный. В сборке он извлекается в отдельный `.css`-файл (или инжектится в dev через `<style>`); область видимости ограничивается только селекторами, которые вы написали.

## scoped

`<style scoped>` добавляет каждому элементу компонента атрибут `data-v-<hash>` и переписывает селекторы через PostCSS:

```vue
<style scoped>
.example {
  color: red;
}
</style>

<template>
  <div class="example">hi</div>
</template>
```

```css
/* результат: .example → .example[data-v-f3f3eg9],
   на элементе появился data-v-f3f3eg9 */
.example[data-v-f3f3eg9] {
  color: red;
}
```

Правила и исключения:

- Стили родителя **не протекают** во внутренности дочерних компонентов.
- **Корневой узел дочернего компонента** получает scope-id и родителя, и ребёнка — так родитель может задать layout корню. Это by design.
- `v-html`-содержимое не получает `data-v-*` и не стилизуется scoped-правилами.

### :deep(), :slotted(), :global()

```vue
<style scoped>
/* провалиться внутрь дочернего компонента */
.wrapper :deep(.inner) {
  color: red;
}
/* результат: .wrapper[data-v-x] .inner */

/* стилизовать контент, переданный в <slot> */
:slotted(div) {
  color: blue;
}

/* выйти из scoped-режима для одного правила */
:global(.legacy-table) {
  border-collapse: collapse;
}
</style>
```

`:deep()` — единственный корректный способ достать до внутренностей чужого компонента из scoped-стилей. Старый синтаксис `::v-deep` и `/deep/` устарел; используйте `:deep()`.

## CSS-модули

`<style module>` превращает классы в хешированные имена и отдаёт карту «оригинальное имя → сгенерированное».

```vue
<script setup lang="ts">
import { useCssModule } from 'vue'

const classes = useCssModule()        // для <style module>
const theme = useCssModule('theme')  // для <style module="theme">
</script>

<template>
  <h1 :class="classes.title">Заголовок</h1>
  <div :class="theme.dark">...</div>
</template>

<style module>
.title { font-size: 24px; }
</style>

<style module="theme">
.dark { background: #111; }
</style>
```

В Options API карта доступна как `this.$style` (для `<style module>` без имени).

> [!warning] Не используйте `$style` и `useCssModule()` одновременно в одном компоненте без нужды: это две точки входа в одну и ту же карту, и в `<script setup>` предпочтителен `useCssModule()` — он типизируется как `Record<string, string>`.

## CSS-переменные через v-bind()

`v-bind()` в `<style>` связывает CSS-значение с реактивным состоянием компонента. Компилятор создаёт CSS-переменную с хешированным именем и обновляет её через `useCssVars`.

```vue
<script setup lang="ts">
import { ref } from 'vue'

const color = ref('#42b883')
const theme = ref({ border: '1px solid #ddd' })
</script>

<template>
  <button class="btn" @click="color = '#35495e'">Сменить цвет</button>
</template>

<style scoped>
.btn {
  color: v-bind(color);
  border: v-bind('theme.border');
  padding: 8px 16px;
}
</style>
```

Особенности:

- имя переменной генерируется (`--7ba5bd90-color`), поэтому обращаться к ней вручную из JS бессмысленно;
- значение приводится к строке; объекты и массивы нужно сериализовать самостоятельно;
- переменная ставится на корневой элемент компонента, а не на каждый узел;
- в SSR значения инлайнятся в разметку — это часть гидратации.

Для статической темы (без реактивности) дешевле объявить переменные в `:root` и использовать обычный `var(--x)`.

## Препроцессоры

```vue
<style lang="scss" scoped>
@use './mixins' as *;
.card {
  @include card-surface;
  &:hover { transform: translateY(-1px); }
}
</style>
```

`lang="scss"` (или `less`, `stylus`) требует установленного пакета (`sass`, `less`) и работает через Vite/`vue-loader`. Дополнительные данные для всех блоков (`additionalData`) задаются в конфиге сборщика. Стили можно вынести в отдельный файл: `<style scoped src="./Card.css"></style>`.

## Несколько блоков и порядок

```vue
<!-- 1. глобальные переменные -->
<style>
:root { --gap: 8px; }
</style>

<!-- 2. scoped-стили компонента -->
<style scoped>
.card { gap: var(--gap); }
</style>

<!-- 3. модуль для динамических классов -->
<style module="theme">
.dark { background: #111; }
</style>
```

Порядок блоков в файле = порядок в собранном CSS. Специфичность считается как обычно: `scoped` добавляет атрибут к каждому селектору (`0,2,0` вместо `0,1,0`), а `:deep()` оставляет внутренний селектор без scope-атрибута. Поэтому scoped-правило может победить глобальное той же специфичности просто за счёт порядка подключения — не полагайтесь на это, повышайте специфичность явно (класс на компоненте, `:where()` для сброса).

## CSP и nonce

В production `<style scoped>` компилируется в обычный CSS-файл — инлайновых стилей нет, строгий CSP (`style-src 'self'`) не мешает. Проблемы начинаются в двух местах:

- **dev-сервер** инжектит стили через `<style>` — для CSP-заголовков в dev нужен nonce или ослабление;
- **`v-bind()` в CSS** создаёт `<style>`-элемент в рантайме — под строгим CSP он будет заблокирован без nonce.

Vue не проставляет nonce сам: он берётся из конфигурации сборщика/сервера (в webpack-мире — `__webpack_nonce__`, в Vite — настройки HTML/CSP на уровне плагина). Под строгим CSP проверьте, что runtime-инжектируемые стили получают nonce, иначе динамические CSS-переменные молча перестанут работать.

## Отличие от CSS Modules

| | `<style scoped>` | `<style module>` |
|---|---|---|
| Механизм | Атрибут `data-v-hash` + селектор | Хеширование имён классов |
| Имена классов | Остаются прежними | Меняются на `_name_hash` |
| Доступ из JS | Не нужен | Через `useCssModule()` / `$style` |
| Динамические классы | Обычные строки | Только через карту |
| Проникновение в детей | `:deep()` | Обычный селектор по хешу бессмысленен |
| Когда выбирать | Большинство компонентов | Строгая изоляция имён, интеграция с CSS-модулями |

Оба режима можно совмещать в одном SFC разными блоками. Подробнее о сравнении подходов — [[CSS Features (Scoped, Modules, :deep, :slotted)]].

## Связанное

[[SFC]] · [[CSS Features (Scoped, Modules, :deep, :slotted)]] · [[v-bind in CSS (Dynamic Styles)]] · [[Class & Style Bindings]] · [[Tailwind CSS & UnoCSS]]
