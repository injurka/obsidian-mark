---
type: note
tags:
  - vue/core
  - vue/core/essentials
  - vue/core/api-styles
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - Composition API
---

# Composition API (Modern)

Схема: две записи одного рантайма — явный `setup()` в `defineComponent` и `<script setup>`, который компилятор разворачивает в тот же вызов.

```mermaid
flowchart TD
  A["SFC-компонент"] --> B{"какой стиль записи?"}
  B -->|"defineComponent и setup()"| C["явный return из setup"]
  C --> D["поля попадают в контекст рендера"]
  B -->|"script setup"| E["компилятор оборачивает содержимое в setup()"]
  E --> F["автоматический return и лучший вывод типов"]
  D --> G["общий рантайм setup"]
  F --> G
  G --> H["render-функция"]
  H --> I["patch и DOM"]
```

## `defineComponent()`

```vue
<script lang="ts">
import { defineComponent, ref } from 'vue';

export default defineComponent({
  name: 'Counter',
  setup() {
    const count = ref(0);

    const increment = () => {
      count.value++;
    };

    return {
      count,
      increment,
    };
  },
});
</script>

<template>
  <div>
    <p>Count: {{ count }}</p>
    <button @click="increment">Increment</button>
  </div>
</template>
```

## `<script setup />`

```vue
<script lang="ts" setup>
import { ref } from 'vue';

const count = ref(0);

const increment = () => {
  count.value++;
};
</script>

<template>
  <div>
    <p>Count: {{ count }}</p>
    <button @click="increment">Increment</button>
  </div>
</template>
```

## Связанное

[[API Styles]] · [[setup() function]] · [[Options API (Classic)]] · [[script setup]] · [[Composition API & Reactivity]]
