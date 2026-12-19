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

# Provide & Inject

`provide` и `inject` являются функциями, которые позволяют реализовать механизм внедрения зависимостей (Dependency Injection). Это означает, что родительский компонент может предоставлять данные или методы для дочерних компонентов, не явно передавать их через пропсы.

## Provide

Функция `provide` используется в родительском компоненте для предоставления данных или методов дочерним компонентам. Она принимает два аргумента:

1. `key` (обязательный): Это ключ, по которому будет доступно предоставленное значение.
    
2. `value` (обязательный): Это значение, которое будет предоставлено дочерним компонентам

## Inject

Функция `inject` используется в дочернем компоненте для получения данных или методов, предоставленных родительским компонентом. Она принимает один аргумент:

1. `key` (обязательный): Это ключ, который должен соответствовать ключу, предоставленному родительским компонентом.


Схема: значение живёт в компоненте-провайдере, а `inject` в любом потомке достаёт его по ключу — без цепочки пропсов через промежуточные уровни.

```mermaid
flowchart TD
    R["Корневой компонент"] -->|"provide(key, value)"| P["Словарь провайдера: key → value"]
    R --> C1["Прямой потомок"]
    C1 --> C2["Глубокий потомок"]
    C2 -->|"inject(key)"| P
    P --> S["Отдаётся тот же объект и тот же ref"]
    S --> U["updateLocation меняет значение у всех потребителей"]
```

## Пример

> Родительский компонент
```ts
<script setup>
import { provide, ref } from 'vue'

const location = ref('North Pole')

function updateLocation() {
  location.value = 'South Pole'
}

provide('location', {
  location,
  updateLocation
})
</script>
```

> Дочерний компонент
```vue
<script setup>
import { inject } from 'vue'

const { location, updateLocation } = inject('location')
</script>

<template>
  <button @click="updateLocation">{{ location }}</button>
</template>
```

## Связанное

- [[Dependency Injection (Provide, Inject Pattern)]]
- [[Props & One-Way Data Flow]]
- [[Components (Vue)]]
- [[Composables (Vue Core)]]
