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

# Как цена из родителя доходит до текста

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · compileScript.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileScript.ts).

Родитель передаёт число 4900. После изменения на 4500 дочерняя карточка должна отобразить новую цену. Важно, где читается пропс и не превратилось ли чтение в одноразовую копию.

Схема перехода от «Привязка родителя» к «Обновление текста».

```mermaid
flowchart LR
  A["Привязка родителя"] --> B["Входные props"] --> C["Чтение внутри эффекта"] --> D["Обновление текста"]
```

```vue
<script setup vapor lang="ts">
const props = defineProps<{ price: number }>()
const initial = props.price
</script>
<template>
  <span>{{ initial }}</span>
  <strong>{{ props.price }}</strong>
</template>
```

`initial` содержит число, полученное один раз во время setup. После обновления родителем рядом окажутся 4900 и 4500. Если цена приходит в виде реактивного выражения, сохраняйте чтение внутри зависимого вычисления. Деструктуризация непосредственно из `defineProps` может преобразовываться компилятором и требует отдельного рассмотрения.

В исходниках проследите, где объявляются пропсы и где обращение к входным данным обрабатывает рантайм. Объявленный пропс и переданный через `attrs` произвольный атрибут решают разные задачи. Для неизвестного атрибута у компонента с несколькими корнями явно задайте, на каком элементе он должен оказаться.

## Ссылки на исходный код

- [`packages/compiler-sfc/src/compileScript.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileScript.ts)
- [`packages/runtime-vapor/src/componentProps.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/componentProps.ts)
- [`packages/runtime-vapor/src/component.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/component.ts)
- [`packages/runtime-vapor/src/apiDefineComponent.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/apiDefineComponent.ts)

## Связанное

[[00 vapor architecture]] · [[05 interop vdom and vapor]]
