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
  - Options API
---

# Options API (Classic)

В объекте опций одну функцию интерфейса удобно проследить от `data()` через `computed` к `methods`. Для двух экземпляров компонента `data()` должна возвращать независимые объекты состояния. В методах, которые читают `this`, используйте обычные функции. Стрелка захватит внешний контекст. Сопоставьте эту запись с [[Composition API (Modern)]] и проверьте одинаковое поведение при повторном монтировании.

Схема: как объект опций превращается в экземпляр и почему всё сходится на `this`.

```mermaid
flowchart TD
  A["объект опций"] --> B["data возвращает состояние"]
  A --> C["computed и methods"]
  A --> D["props, emits, components"]
  B --> E["экземпляр компонента"]
  C --> E
  D --> E
  E --> F["this — прокси на data, props и methods"]
  F --> G["шаблон читает поля через this"]
  G --> H["изменение this.message"]
  H --> I["реактивный trigger"]
  I --> J["повторный рендер"]
```

## Классическая реализация

```vue
<script>
export default {
  data() {
    return {
      message: 'Hello, Vue!'
    };
  },
  methods: {
    changeMessage() {
      this.message = 'Hello, World!';
    }
  }
};
</script>

<template>
  <div>
    <h1>{{ message }}</h1>
    <button @click="changeMessage">Change Message</button>
  </div>
</template>
```

## Через множество `defineComponent`

```vue
<script lang="ts">
import { defineComponent } from 'vue';

const Button1 = defineComponent({
  name: 'Button1',
  template: `<button>Button 1</button>`
});

const Button2 = defineComponent({
  name: 'Button2',
  template: `<button>Button 2</button>`
});

export default {
  components: {
    Button1,
    Button2
  }
};
</script>

<template>
  <div>
    <Button1 />
    <Button2 />
  </div>
</template>
```

## Через `defineComponent` и `components`

```vue
<script lang="ts">
import { defineComponent } from 'vue';

export default defineComponent({
  name: 'App',
  components: {
    Button1: defineComponent({
      name: 'Button1',
      template: `<button @click="handleClick">Button 1</button>`,
      methods: {
        handleClick() {
          alert('Button 1 clicked');
        }
      }
    }),
    Button2: defineComponent({
      name: 'Button2',
      template: `<button @click="handleClick">Button 2</button>`,
      methods: {
        handleClick() {
          alert('Button 2 clicked');
        }
      }
    })
  }
});
</script>

<template>
  <div>
    <Button1 />
    <Button2 />
  </div>
</template>
```

## Связанное

[[Composition API (Modern)]] · [[setup() function]] · [[Options API Hooks]] · [[API Styles]] · [[Vue 2 to Vue 3 Migration]]
