# Управление состоянием (State Management)

В Nuxt есть несколько подходов для управления глобальным состоянием: встроенный `useState` и внешние библиотеки, такие как Pinia.

## Встроенный useState

`useState` - это реактивный, SSR-совместимый глобальный стейт.
Пока счётчик нужен только одной карточке, достаточно локального `ref(1)`. Для общей корзины, которую читают карточка и шапка приложения, [[useState]] позволяет передать начальное значение с сервера и разделить его между компонентами по ключу. Это не устраняет расхождения, вызванные разметкой или часовым поясом.

Пример использования:
```vue
<script setup>
const counter = useState('counter', () => 0)
const increment = () => counter.value++
</script>

<template>
  <div>
    Счетчик: {{ counter }}
    <button @click="increment">+</button>
  </div>
</template>
```

Глобальное использование через Composables (в папке `app/composables/states.ts`):
```ts
export const useCounter = () => useState<number>('counter', () => 0)
```

## Pinia

Для сложных приложений рекомендуется использовать Pinia - официальный стейт-менеджер для Vue, который отлично интегрируется с Nuxt через модуль `@pinia/nuxt`.

Установка:
```bash
npm install pinia @pinia/nuxt
```

Добавление в `nuxt.config.ts`:
```ts
export default defineNuxtConfig({
  modules: ['@pinia/nuxt']
})
```

Пример хранилища (Store) в `app/stores/user.ts`:
```ts
import { defineStore } from 'pinia'

export const useUserStore = defineStore('user', {
  state: () => ({
    name: '',
    isLoggedIn: false
  }),
  actions: {
    login(name: string) {
      this.name = name
      this.isLoggedIn = true
    }
  }
})
```


Флаг `isLoggedIn` в этом примере иллюстрирует обновление интерфейса. Проверка доступа выполняется отдельно в [[Middleware и авторизация (Nuxt)]].
