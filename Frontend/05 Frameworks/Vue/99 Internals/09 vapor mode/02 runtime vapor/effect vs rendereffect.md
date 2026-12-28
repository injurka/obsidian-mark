---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-28
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# Почему renderEffect участвует в планировании

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · renderEffect.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/renderEffect.ts).

Первый вывод цены нужен сразу. Два изменения цены в одном обработчике желательно довести до DOM согласованно с другими обновлениями компонента. Эти задачи разделены в реализации.

Схема перехода от «renderEffect» к «Обновление DOM».

```mermaid
flowchart LR
  A["renderEffect"] --> B["Первый run"] --> C["Изменение источника"] --> D["notify и очередь"] --> E["Обновление DOM"]
```

## Порядок в исходнике

1. Функция `renderEffect` в обычном пути создаёт `RenderEffect` и вызывает `run()`. В области `v-once` код может быть выполнен напрямую без постоянной подписки.
2. `RenderEffect` расширяет `ReactiveEffect`. Помимо функции важны владелец, порядок выполнения и участие в жизненном цикле.
3. При уведомлении `notify` проверяет паузу и передаёт задачу в `queueJob`. Поэтому первое выполнение и следующее обновление проходят по разным путям.

```vue
<script setup vapor>
import { ref, nextTick } from 'vue'
const price = ref(4900)
async function discount() {
  price.value = 4700
  price.value = 4500
  await nextTick()
  console.log(price.value) // 4500
}
</script>
<template><button @click="discount">{{ price }}</button></template>
```

Лог показывает итоговое значение модели. Чтобы узнать число записей в DOM, поставьте точку останова в помощнике обновления текста. `nextTick` полезен для проверки после очереди Vue, он сам по себе не подтверждает, что кадр уже показан на экране. Не вызывайте внутренний `renderEffect` из обычного пользовательского компонента ради планирования.

## Ссылки на исходный код

- [`packages/runtime-vapor/src/renderEffect.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/renderEffect.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/reactivity/src/effect.ts)
- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-core/src/scheduler.ts)

## Связанное

[[reactivity bindings no vdom]] · [[nextTick()]]
