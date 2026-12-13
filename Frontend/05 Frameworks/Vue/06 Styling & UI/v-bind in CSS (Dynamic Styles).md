---
type: note
tags:
  - vue/styling
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# v-bind in CSS (Dynamic Styles)

`v-bind()` внутри `<style>` связывает CSS-значение с состоянием компонента: SFC-компилятор превращает вызов в CSS-переменную, а её значение подставляет инлайн-стилем на корневой элемент. Это единственный штатный способ прокинуть реактивное значение туда, куда не достаёт `:style` — в псевдоэлементы, `@media` и `@keyframes`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `v-bind()` в CSS стабилен с Vue 3.2, синтаксис с тех пор не менялся.

## Как это работает

Схема: значение из `ref` проходит компилятор SFC, попадает в CSS-переменную инлайн-стилем и дальше обновляется без перегенерации CSS.

```mermaid
flowchart TD
  S["const color = ref('tomato')"] --> B["v-bind(color) в style scoped"]
  B --> C["компилятор: var(--hash-color)"]
  C --> D["инлайн-стиль на корне: --hash-color: tomato"]
  D --> E["CSS применяет значение"]
  S --> W["color.value = navy"]
  W --> F["тот же эффект рендера, что у шаблона"]
  F --> G["style.setProperty на корне"]
  G --> E
  D --> X["работает в псевдоэлементах, медиа и keyframes"]
```

```vue
<script setup lang="ts">
import { ref } from 'vue'

const color = ref('tomato')
</script>

<template>
  <p class="text">привет</p>
</template>

<style scoped>
.text {
  color: v-bind(color);
}
</style>
```

Компилятор оставляет CSS статическим, а значение уносит в переменную:

```css
/* то, что реально попадает в бандл */
.text[data-v-f3f3eg9] {
  color: var(--7ba5bdd6-color);
}
```

```html
<!-- корневой элемент получает инлайн-стиль -->
<p class="text" data-v-f3f3eg9 style="--7ba5bdd6-color: tomato">привет</p>
```

Имя переменной — `--<hash>-<выражение>`: хэш считается от пути файла, поэтому стабилен между сборками, а разные компоненты с одинаковым именем переменной не конфликтуют. При изменении `color` Vue не перегенерирует стили, а обновляет одно CSS-свойство на элементе.

## Синтаксис

- `v-bind(color)` — простое имя из `setup()`.
- `v-bind('theme.color')` — любое JS-выражение, обязательно в кавычках.
- `v-bind('props.width')`, `v-bind('items.length')` — тоже валидные выражения, но пересчёт идёт на каждый рендер, поэтому лучше `computed`.

```vue
<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ size: number; tone?: 'brand' | 'danger' }>()

// единица измерения добавляется в JS, в CSS приходит готовая длина
const width = computed(() => `${props.size}px`)
const accent = computed(() => (props.tone === 'danger' ? '#e5484d' : '#5b8cff'))
</script>

<template>
  <div class="bar" />
</template>

<style scoped>
.bar {
  width: v-bind(width);
  background: v-bind(accent);
}
</style>
```

## Где `v-bind()` выигрывает у `:style`

| Сценарий | `:style="{ color }"` | `v-bind(color)` |
|---|---|---|
| Псевдоэлементы `::before`, `::after` | не достаёт | работает |
| `@media` / `@supports` | не достаёт | работает |
| `@keyframes` и `transition` по значению | неудобно | работает |
| Приоритет | инлайн, перебивает всё | переменная, обычный каскад |
| Несколько значений сразу | громоздкий объект | по одному на свойство |
| CSP без `unsafe-inline` | блокируется | блокируется так же |

```vue
<!-- ❌ цвет нельзя использовать в псевдоэлементе и в медиазапросе -->
<div :style="{ color: theme.fg }">...</div>

<!-- ✅ цвет живёт в CSS, значение приходит переменной -->
<div class="card">...</div>
```

## Реактивность

`v-bind()` подключается к тому же эффекту рендера, что и шаблон: переменные пересчитываются при каждом обновлении компонента и применяются через `style.setProperty` на корень. Отсюда два следствия:

- Переменная обновится и без перерисовки DOM-узлов — патч идёт в `patchStyle`.
- Если значение зависит от `ref`, которое меняется 60 раз в секунду (позиция мыши, скролл), вы получите 60 записей в инлайн-стиль. Для таких случаев берите `:style` с `transform` или WAAPI.

## Производительность

- Стоимость одного обновления — запись CSS-переменной, без пересчёта таблицы стилей. Это дешевле, чем менять классы, вызывающие перестройку каскада.
- Стоимость растёт линейно от числа переменных: десять `v-bind()` в одном компоненте — десять `setProperty` на каждый рендер.
- Переменные на корне наследуются вниз, поэтому дочерние элементы могут использовать их без собственных `v-bind()`.
- Не биндите значения, от которых зависят размеры (ширина, высота, отступы), если они меняются в анимации: это layout на каждый кадр. Анимируйте `transform`/`opacity`.

## Ограничения

> [!warning] Главное ограничение: `v-bind()` существует только в `<style>` однофайлового компонента. Во внешнем `.css`, в `<style>` из HTML и в CSS-модулях вне SFC его нет.

- **Препроцессоры.** Sass/Less компилируются до обработки `v-bind()`. Внутри аргумента нельзя использовать `$переменные`, миксины и функции препроцессора — только JS-выражение. Вложенные правила и `&` работают нормально.
- **Не в условиях.** `@media (min-width: v-bind(x))` не сработает: параметры at-правил не являются декларациями.
- **Не в селекторах и не в именах свойств.** Только значение.
- **Один корень.** Переменные ставятся на корневой элемент. У компонента с несколькими корнями (fragment) гарантий нет — держите один корень.
- **CSP.** Значение приходит инлайн-стилем, поэтому строгая политика `style-src` без `unsafe-inline` его заблокирует. См. [[Security: XSS, CSRF & CSP]].
- **Нет типизации.** Содержимое `<style>` не проверяется `vue-tsc`: опечатка в имени даст не ошибку сборки, а пустое значение. Проверяйте имена через `computed` с явным типом.

## SSR и гидратация

На сервере переменная попадает в тот же инлайн-стиль, что и на клиенте, поэтому расхождений обычно нет — при условии, что значение детерминировано.

```vue
<script setup lang="ts">
// ❌ на сервере и клиенте будут разные значения → mismatch
const seed = Math.random()
// ❌ зависит от часового пояса и времени рендера
const now = new Date().toLocaleTimeString()
</script>
```

Если расхождение всё же нужно (например, тема из `localStorage`), Vue 3.5+ разрешает точечно его подавить:

```vue
<template>
  <!-- style — один из поддерживаемых видов: text, children, class, style, attribute -->
  <div class="root" data-allow-mismatch="style" />
</template>
```

## Пример: тема приложения на токенах

```vue
<!-- App.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue'

type ThemeName = 'light' | 'dark'

const theme = ref<ThemeName>('light')
const isDark = computed(() => theme.value === 'dark')

// дизайн-токены: единственный источник правды и для CSS, и для JS
const tokens = computed(() => ({
  bg: isDark.value ? '#0b0b0f' : '#ffffff',
  fg: isDark.value ? '#f2f2f5' : '#16161a',
  accent: '#5b8cff',
  radius: '12px',
  gap: '16px',
  gapLg: '32px',
}))
</script>

<template>
  <div class="app">
    <button class="app__toggle" @click="theme = isDark ? 'light' : 'dark'">
      {{ isDark ? 'Светлая тема' : 'Тёмная тема' }}
    </button>
    <slot />
  </div>
</template>

<style scoped>
.app {
  background: v-bind('tokens.bg');
  color: v-bind('tokens.fg');
  padding: v-bind('tokens.gap');
  transition: background-color 0.2s ease, color 0.2s ease;
}

/* псевдоэлемент — сценарий, недоступный для :style */
.app__toggle::after {
  content: '';
  display: block;
  height: 2px;
  background: v-bind('tokens.accent');
}

/* и медиазапрос — тоже */
@media (min-width: 768px) {
  .app {
    padding: v-bind('tokens.gapLg');
    border-radius: v-bind('tokens.radius');
  }
}
</style>
```

Токены в `computed` — компромисс: они реактивны, типизированы в JS и не требуют генерации CSS-файлов. Если токенов становится больше десятка, выносите их в CSS-переменные на `:root` и переключайте классом на `<html>` — тогда `v-bind()` нужен только для по-настоящему локальных значений.

## Связанное

- [[CSS Features (Scoped, Modules, :deep, :slotted)]]
- [[SFC Style Blocks]]
- [[Class & Style Bindings]]
- [[Tailwind CSS & UnoCSS]]
- [[Server-Side Rendering (SSR)]]
