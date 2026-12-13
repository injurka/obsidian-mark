---
type: note
tags:
  - vue/core
  - vue/core/macros
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# defineExpose

**Макрос компилятора**, работающий только внутри `<script setup>`. Импортировать его не нужно: при сборке он превращается в опцию `expose` компонента.

Используется для определения какие свойства или методы компонента должны быть доступны в родительском компоненте или в контексте Vue. Вот пример использования `defineExpose` с `<script setup>`:

Схема: что попадает в родительский `ref` при наличии и при отсутствии `defineExpose`.

```mermaid
flowchart TD
    A["script setup ребёнка"] --> B["defineExpose с объектом"]
    B --> C["exposed proxy на инстансе"]
    C --> D["template ref у родителя"]
    D --> E["childRef.value.exposedProperty"]
    A --> F["вызова defineExpose нет"]
    F --> G["инстанс закрыт: доступны только встроенные свойства вроде $el"]
```

## Примеры

Родительский компонент:

<template>
  <ChildComponent ref="childComponentRef" />
</template>
```vue
<script setup lang="ts">
import { ref, onMounted, Ref } from 'vue';
import ChildComponent from './ChildComponent.vue';

// Определяем тип для дочернего компонента
type ChildComponentRef = InstanceType<typeof ChildComponent>;

// Определяем тип для экспортированного свойства
type ExposedProperty = {
  exposedProperty: string;
};

const childComponentRef = ref<ChildComponentRef & ExposedProperty>(null);

onMounted(() => {
  // Доступ к экспортированному свойству дочернего компонента
  if (childComponentRef.value) {
    console.log(childComponentRef.value.exposedProperty);
  }
});
</script>

<template>
  <ChildComponent ref="childComponentRef" />
</template>
```

Дочерний компонент:

```vue
<script setup lang="ts">
import { ref, defineExpose } from 'vue';

const exposedProperty = ref('Hello from child component');

// Экспорт свойства
defineExpose({
  exposedProperty
});
</script>

<template>
  <!-- Содержимое дочернего компонента -->
</template>
```

## Связанное

[[Macros]] · [[Component Refs & defineExpose]] · [[Template Refs]] · [[useTemplateRef]]
