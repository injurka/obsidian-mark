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

# Vapor и путь от шаблона к DOM

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · compileScript.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileScript.ts).

Что происходит с ценой, когда вместо 4900 приходит 4500? Для простого текстового выражения Vapor может сохранить ссылку на текстовый узел и обновить его внутри реактивного эффекта. При этом по-прежнему нужны компилятор, реактивность, управление жизненным циклом и планировщик.

Схема перехода от «Шаблон SFC» к «Обновление текста».

```mermaid
flowchart LR
  A["Шаблон SFC"] --> B["Статическая основа и операции"] --> C["Создание узла"] --> D["Первое чтение цены"] --> E["Обновление текста"]
```

## Пример, который можно собрать

```vue
<script setup vapor lang="ts">
const { price } = defineProps<{ price: number }>()
</script>
<template><strong>{{ price }}</strong></template>
```

При клиентской компиляции этого SFC с `inlineTemplate: true` получаем `defineVaporComponent`, объявление обязательного числового пропса и код внутри `setup`. Сначала вызывается фабрика для `strong`. Затем `txt` находит текстовый узел. `renderEffect` читает `__props.price` и передаёт строку в `setText`. При следующем изменении цены заново выполняется работа, связанная с этим чтением.

## Что меняется для списка

В шаблоне с `v-for` нужно понимать, какие элементы переместились, добавились или исчезли. В тесте со списком имён компилятор сгенерировал `createFor` с функцией ключа. Устранение обхода общего VNode-дерева не отменяет работу по сопоставлению элементов списка. Используйте стабильный ключ и измеряйте массовую перестановку отдельно от изменения подписи одной строки.

Для сравнения двух реализаций сохраните одинаковую разметку и данные. В панели Performance раздельно сравните монтирование, обновление одной цены и перестановку всех строк. В смешанной сборке учитывайте загрузку обоих рантаймов.

## Ссылки на исходный код

- [`packages/compiler-sfc/src/compileScript.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileScript.ts)
- [`packages/compiler-vapor/src/compile.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/compile.ts)
- [`packages/runtime-vapor/src/apiCreateFor.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/apiCreateFor.ts)
- [`packages/runtime-vapor/src/renderEffect.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/renderEffect.ts)

## Связанное

[[compile template to dom ops]] · [[03 vapor components and props]] · [[04 vapor ssr]] · [[05 interop vdom and vapor]]
