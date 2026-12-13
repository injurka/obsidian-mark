---
type: note
tags:
  - vue/core
  - vue/core/components
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Teleport
---

# Teleport (Components)

`<Teleport>` выносит часть шаблона в другой DOM-узел, сохраняя логическую принадлежность компоненту: обработчики, props, inject и DevTools-иерархия остаются на месте. Нужен там, где CSS-контекст мешает: модалки, тултипы, дропдауны, тосты.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). `defer` — с 3.5.

## Зачем: проблема контекста

`position: fixed` перестаёт быть «относительно окна», если у любого предка есть `transform`, `perspective` или `filter`. А `z-index` ограничен контекстом наложения предка. Модалка, отрендеренная глубоко в разметке, ломается от чужого `transform: translateZ(0)`.

```vue-html
<div class="page" style="transform: translateZ(0)">
  <MyModal /> <!-- position: fixed внутри трансформированного предка — «прилип» к нему -->
</div>
```

`<Teleport to="body">` физически переносит DOM-узел в `body`, оставляя компонент логическим ребёнком `MyModal`.

Схема: два дерева одновременно — логическое остаётся у компонента, физическое уезжает в цель.

```mermaid
flowchart TD
  subgraph L["Логическое дерево компонентов"]
    APP["App"] --> MOD["AppModal"]
    MOD --> TP["Teleport to=body"]
    TP --> MODAL["модалка: props, inject и события как обычно"]
  end
  subgraph PH["Физическое DOM-дерево"]
    BODY["body"] --> PAGE["div app: transform ломает position fixed"]
    BODY --> OVER["модалка и оверлей в body"]
  end
  TP -.->|"переносит DOM-узлы"| OVER
```

## `to` и `disabled`

```vue-html
<!-- селектор -->
<Teleport to="body">…</Teleport>
<!-- конкретный элемент -->
<Teleport :to="containerEl">…</Teleport>

<!-- выключить перенос: контент останется на месте -->
<Teleport to="body" :disabled="isMobile">…</Teleport>
```

`to` принимает CSS-селектор или реальный DOM-элемент. `disabled` можно переключать в рантайме — содержимое переедет обратно в исходное место (полезно для «оверлей на десктопе, инлайн на мобиле»).

## Несколько телепортов в одну цель

Порядок — простой append: кто смонтировался позже, тот ниже в целевом контейнере.

```vue-html
<Teleport to="#modals"><div>A</div></Teleport>
<Teleport to="#modals"><div>B</div></Teleport>
```

```html
<div id="modals">
  <div>A</div>
  <div>B</div>
</div>
```

Для модалок, которые открываются поверх друг друга, это удобно: свежая модалка автоматически оказывается последней в контейнере и перекрывает предыдущую при одинаковом `z-index`.

## `defer` (Vue 3.5+)

Обычно цель должна существовать в момент монтирования. `defer` откладывает разрешение цели до момента, когда смонтировалась остальная часть приложения:

```vue-html
<Teleport defer to="#late-div">…</Teleport>

<!-- цель рендерится ниже в том же шаблоне -->
<div id="late-div"></div>
```

Ограничение: цель должна появиться в том же тике монтирования/обновления. Если `<div id="late-div">` создаётся через секунду после `mounted`, `defer` не спасёт — будет ошибка о ненайденной цели. По поведению `defer` близок к хуку `mounted`.

## Ограничения и нюансы

| Нюанс | Что это значит |
|---|---|
| Цель должна существовать | иначе warning `Failed to locate Teleport target`; при SSR-гидрации — ошибка |
| Логическая иерархия сохраняется | provide/inject, props и события работают как обычно |
| DevTools | компонент показан под своим родителем, а не под целью |
| Scoped CSS | стили применяются: `data-v-*` остаётся на телепортированных узлах |
| Несколько детей | `<Teleport>` может содержать несколько корневых узлов |
| `v-if` внутри | переключается без пересоздания телепорта |
| Порядок вставки | append, без сортировки и без учёта `z-index` |

## SSR и teleports

При серверном рендере содержимое телепортов **не попадает** в основной HTML-стринг: оно складывается в `ctx.teleports`, и его нужно вставить в финальную страницу вручную.

```ts
const ctx: Record<string, any> = {}
const html = await renderToString(app, ctx)

console.log(ctx.teleports) // { '#teleported': '<div>…</div>' }
```

> [!warning] Не телепортируй в `body` при SSR
> В `body` уже лежит серверная разметка приложения, и Vue не сможет определить, откуда начинать гидрацию. Используй отдельный контейнер, например `<div id="teleported"></div>`, в котором лежит только телепортированный контент.

В Nuxt при SSR модалку часто монтируют только на клиенте: `<ClientOnly>` или `v-if="isMounted"` вокруг телепорта.

## Пример: модалка

```vue
<!-- components/AppModal.vue -->
<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ close: [] }>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

watch(open, (value) => {
  if (value) window.addEventListener('keydown', onKeydown)
  else window.removeEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open" class="modal-backdrop" @click.self="emit('close')">
        <div class="modal" role="dialog" aria-modal="true">
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>

  <!-- триггер остаётся в исходном месте разметки -->
  <slot name="trigger" />
</template>
```

```vue-html
<AppModal v-model:open="isOpen">
  <template #trigger>
    <button @click="isOpen = true">Открыть</button>
  </template>
  <p>Контент модалки</p>
</AppModal>
```

## Порталы в общий контейнер

Частая схема — один слой оверлеев в `index.html` и все всплывающие элементы туда:

```html
<!-- index.html -->
<body>
  <div id="app"></div>
  <div id="overlays"></div>
</body>
```

```vue-html
<Teleport to="#overlays">
  <ToastStack />
</Teleport>
<Teleport to="#overlays">
  <CommandPalette v-if="paletteOpen" />
</Teleport>
```

Плюсы: единая точка для `z-index`, фокуса и «клика вне»; вложенные оверлеи не конфликтуют с `overflow: hidden` страницы.

## Связанное

- [[Transitions & TransitionGroup]]
- [[Components (Vue)]]
- [[Server-Side Rendering (SSR)]]
- [[Compound Components (Vue)]]
- [[CSS Features (Scoped, Modules, :deep, :slotted)]]
