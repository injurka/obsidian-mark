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

# Привязка классов и стилей

`:class` и `:style` принимают не только строку, но и объекты и массивы. Vue нормализует их в плоскую строку перед записью в DOM, поэтому условные классы можно описывать данными, не склеивая строки вручную и не порождая «undefined» и двойные пробелы.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

Схема: нормализация значений `:class` и `:style` перед записью в DOM.

```mermaid
flowchart TD
  A[":class строка"] --> N["normalizeClass"]
  B[":class объект"] --> N
  C[":class массив"] --> N
  N --> D["falsy отброшены, вложенные массивы развёрнуты"]
  D --> E["плоская строка классов"]
  F[":style объект, массив"] --> MS["normalizeStyle"]
  MS --> H["порядок сохраняется, побеждает последний ключ"]
  H --> I["вендорные префиксы"]
  E --> J["запись атрибута class"]
  I --> K["запись через style.setProperty"]
  J --> L["DOM-элемент"]
  K --> L
```

## :class — строка, объект, массив

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'

const isActive = ref(true)
const hasError = ref(false)
const size = ref<'sm' | 'md' | 'lg'>('md')
</script>

<template>
  <!-- строка: статический набор -->
  <div class="card"></div>

  <!-- объект: ключ — класс, значение — условие -->
  <div :class="{ active: isActive, 'text-danger': hasError }"></div>

  <!-- массив: смесь строк и объектов -->
  <div :class="['card', size === 'lg' ? 'card--lg' : '', { 'is-active': isActive }]"></div>

  <!-- статический class и :class сосуществуют и объединяются -->
  <div class="card" :class="{ active: isActive }"></div>
</template>
```

Результат нормализации — строка классов. Falsy-значения (`false`, `null`, `undefined`, `''`, `0`) отбрасываются, вложенные массивы разворачиваются, порядок сохраняется. Дубликаты Vue **не** удаляет: `class="card"` + `:class="'card'"` дадут `class="card card"` — визуально безвредно, но засоряет DOM и мешает отладке.

## :class через computed

Самый поддерживаемый паттерн: шаблон остаётся плоским, логика тестируется отдельно.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'

type Variant = 'primary' | 'secondary' | 'danger'

const props = withDefaults(
  defineProps<{ variant?: Variant; disabled?: boolean; loading?: boolean }>(),
  { variant: 'primary' },
)

const classes = computed<Record<string, boolean>>(() => ({
  btn: true,
  [`btn--${props.variant}`]: true,
  'btn--disabled': props.disabled,
  'btn--loading': props.loading,
}))
</script>

<template>
  <button :class="classes" :disabled="disabled || loading">
    <slot />
  </button>
</template>
```

Альтернатива — массив с тернарниками прямо в шаблоне; допустимо для 2–3 условий, дальше читаемость падает.

## :style — объект и массив

```vue
<script setup lang="ts">
import { ref, computed, type CSSProperties } from 'vue'

const color = ref('#42b883')
const fontSize = ref(14)

const textStyle = computed<CSSProperties>(() => ({
  color: color.value,
  fontSize: `${fontSize.value}px`,
}))

const boxStyle = ref<CSSProperties>({
  display: 'flex',
  'font-weight': 600, // kebab-case тоже работает, но в объекте чаще camelCase
})
</script>

<template>
  <!-- объект -->
  <p :style="textStyle">Текст</p>

  <!-- массив объектов: применяются по порядку, последний побеждает -->
  <div :style="[boxStyle, { padding: '12px' }]"></div>

  <!-- инлайн-объект: допустимо для одного-двух свойств -->
  <span :style="{ color, fontSize: fontSize + 'px' }">…</span>
</template>
```

Vue сам добавляет вендорные префиксы: если браузер не поддерживает свойство, проверяются префиксные варианты. Для нестандартных случаев можно передать массив значений — браузер возьмёт последнее поддерживаемое:

```vue
<template>
  <div :style="{ display: ['-webkit-box', '-ms-flexbox', 'flex'] }"></div>
</template>
```

## CSS-переменные через :style

Custom properties передаются как обычные ключи объекта. Тип `CSSProperties` во Vue допускает ключи вида `--*`, поэтому приведение не нужно.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'

const hue = ref(210)
const themeStyle = computed(() => ({
  '--accent-h': String(hue.value),
  '--accent': `hsl(${hue.value} 80% 50%)`,
}))
</script>

<template>
  <section :style="themeStyle" class="panel">
    <button class="panel__action">Кнопка</button>
  </section>
</template>

<style scoped>
.panel {
  border: 1px solid var(--accent);
}
.panel__action {
  background: var(--accent);
  color: white;
}
</style>
```

Значения переменных приводите к строке: числа без единиц измерения допустимы не для всех свойств. Для статического набора переменных чище использовать `v-bind()` в `<style>` — см. [[v-bind in CSS (Dynamic Styles)]].

## Почему не склеивать классы вручную

```vue
<!-- ❌ ручная конкатенация -->
<div :class="'btn btn--' + variant + (disabled ? ' btn--disabled' : '') + (loading ? ' btn--loading' : '')"></div>

<!-- ❌ тернарник с пустой строкой оставляет лишние пробелы -->
<div :class="'card ' + (isActive ? 'active' : '')"></div>

<!-- ✅ объект: условия выражены данными -->
<div :class="['btn', `btn--${variant}`, { 'btn--disabled': disabled, 'btn--loading': loading }]"></div>
```

Причины:

- **Пробелы и «undefined».** `undefined` в конкатенации даёт строку `"undefined"` в атрибуте.
- **Нет декларативности.** Условие спрятано в строке, его не видно в DevTools и не покрыть тестом.
- **Конфликты.** Ручная склейка не решает конфликт двух классов, задающих одно свойство, — это всё равно вопрос CSS-специфичности и порядка.
- **Нормализация.** Vue уже умеет разворачивать массивы и отбрасывать falsy — не дублируйте эту логику.

Если классов становится много и они вариантные, лучше вынести их в утилиту (`clsx`, `class-variance-authority`, `tailwind-merge`) и передавать результат в `:class` строкой.

## Типизация

```ts
import type { CSSProperties } from 'vue'

// объект условий
const classes: Record<string, boolean> = { active: true }

// union-ключи для вариантов
type Variant = 'primary' | 'danger'
const variantClass = computed<string>(() => `btn--${props.variant}`)

// стили
const style: CSSProperties = { color: 'red', '--gap': '8px' }
```

`CSSProperties` приходит из `vue` (реэкспорт `csstype` с поддержкой `--*`). Без типа объект со свойством `fontSize` всё равно пройдёт, но опечатка `fontSzie` не будет поймана.

> [!tip] `:style` с объектом создаёт новый объект на каждом рендере. Внутри `v-for` по сотням строк выносите стиль в `computed` или константу — иначе получите лишние аллокации и сравнения на каждом кадре.

## Практика

**Упражнение.** Собрать `AppButton.vue` с вариантами, размерами и состоянием загрузки плюс демо-панель, где цвет кнопки управляется CSS-переменной через `:style`. 30 минут.

- **Шаги:**
    1. Объяви props `variant`, `size`, `loading`, `disabled` через `withDefaults` и собери классы в `computed<Record<string, boolean>>`: `btn`, `btn--variant`, `btn--size`, `btn--loading`.
    2. Оставь статический `class="btn"` и добавь `btn: true` в объект: в DOM получится `class="btn btn"`. Убери дубль и зафиксируй, что Vue дубликаты не схлопывает.
    3. Переведи стили на массив `[baseStyle, sizeStyle]`, где `padding` задан в обоих объектах. Проверь, что побеждает последний.
    4. Сделай слайдер `hue` и передавай `--accent-h` через `:style`, а в `<style scoped>` используй `hsl(var(--accent-h) 80% 50%)`. Покрути слайдер: цвет меняется без изменения набора классов.
    5. Замени в песочнице ручную конкатенацию `'btn btn--' + variant` на объект и убедись, что в атрибуте нет `undefined` и двойных пробелов.

- **Критерий готовности:**
    - При `variant="ghost"` в DOM ровно `btn` и `btn--ghost`, без дублей и без `btn--undefined`.
    - При `disabled` класс `btn--loading` не появляется.
    - Смена `hue` меняет цвет кнопки, а список классов в Elements остаётся прежним.

**Вопросы для самопроверки.**

1. Как объединяются статический `class` и `:class`, и удаляет ли Vue дубликаты?
   <details><summary>Ответ</summary>Значения объединяются в одну строку, falsy-ветки отбрасываются, вложенные массивы разворачиваются. Дубликаты не удаляются: class="card" плюс :class="'card'" дадут card card.</details>
2. Почему `:class="'card ' + (isActive ? 'active' : '')"` — плохая идея?
   <details><summary>Ответ</summary>Конкатенация оставляет лишние пробелы и легко даёт строку undefined в атрибуте. Условие спрятано в строке, его не видно в DevTools и не покрыть тестом, а нормализацию Vue уже умеет делать сам.</details>
3. Что произойдёт при `:style="{ display: ['-webkit-box', '-ms-flexbox', 'flex'] }"`?
   <details><summary>Ответ</summary>Vue нормализует массив значений для одного свойства и записывает варианты по порядку. Браузер применит последнее поддерживаемое значение, остальные проигнорирует.</details>

## Связанное

[[v-bind in CSS (Dynamic Styles)]] · [[CSS Features (Scoped, Modules, :deep, :slotted)]] · [[Tailwind CSS & UnoCSS]] · [[Template Syntax & Data Binding]] · [[Conditional Rendering]]
