---
type: note
tags:
  - vue/architecture
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Smart vs Presentational Components

Разделение на «умные» (контейнеры) и «презентационные» компоненты — это способ отделить знание о данных от разметки. Контейнер знает, где взять данные и что сделать с событием; презентационный компонент знает только, как выглядит кусок интерфейса при заданных props.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Pinia 4.1.0, Vue Router 5.7.1. Паттерн не привязан к версии; в Vue его часто заменяют композаблами, но граница «данные / вид» остаётся полезной.

## Два типа

| | Контейнер (smart) | Презентационный (dumb) |
|---|---|---|
| Знает про API, стор, router | да | нет |
| Получает данные | из стора, композабла, route loader | только через props |
| Общается наружу | вызывает действия, навигацию | emits событий |
| Локальное состояние | состояние страницы | UI-состояние: открыто, наведение, фокус |
| Тестируется | с MSW и стабами зависимостей | монтированием с props, без моков |
| Переиспользуется | редко, привязан к сценарию | в разных местах и в Storybook |

Граница не обязана совпадать с файлом: контейнером может быть страница, а презентационным — виджет внутри неё.

## Поток данных

Схема: данные идут вниз через props, намерения — вверх через события; контейнер — единственное место, где есть доступ к API и стору.

```mermaid
flowchart TD
  API["API-клиент"] --> ST["Pinia store"]
  ST --> C["Контейнер: страница или виджет"]
  C -->|"props: users, loading"| P["Презентационный компонент"]
  P -->|"emit: select, retry"| C
  C -->|"action"| ST
  P --> DOM["Разметка и доступность"]
```

## Презентационный компонент

```vue
<!-- entities/user/ui/UserList.vue -->
<script setup lang="ts">
import type { User } from '../model/types'

defineProps<{
  users: User[]
  selectedId: string | null
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [id: string]
  retry: []
}>()
</script>

<template>
  <section class="user-list" aria-label="Пользователи">
    <p v-if="loading" aria-live="polite">Загрузка…</p>

    <ul v-else-if="users.length">
      <li v-for="user in users" :key="user.id">
        <button
          type="button"
          :aria-pressed="user.id === selectedId"
          @click="emit('select', user.id)"
        >
          {{ user.name }}
        </button>
      </li>
    </ul>

    <div v-else>
      <p>Пользователей нет.</p>
      <button type="button" @click="emit('retry')">Обновить</button>
    </div>
  </section>
</template>
```

Здесь нет ни `fetch`, ни `useRoute`, ни стора. Компонент можно отрендерить в Storybook с тремя наборами props и проверить все состояния без сети.

## Контейнер

```vue
<!-- pages/users/ui/UsersPage.vue -->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { UserList, useUserStore } from '@/entities/user'

// useUserStore предоставляет users, loading и loadAll()
const store = useUserStore()
const { users, loading } = storeToRefs(store)
const selectedId = ref<string | null>(null)

onMounted(() => store.loadAll())

function select(id: string) {
  selectedId.value = id
}
</script>

<template>
  <UserList
    :users="users"
    :selected-id="selectedId"
    :loading="loading"
    @select="select"
    @retry="store.loadAll()"
  />
</template>
```

Контейнер отвечает на вопросы «откуда данные», «что делать при выборе», «куда перейти». Презентационный — «как это выглядит и доступно ли с клавиатуры».

## Где делать fetch

| Место | Когда уместно |
|---|---|
| Контейнер | действие пользователя, локальная загрузка блока |
| Route loader / `onBeforeRouteEnter` | данные нужны до показа страницы |
| Стор сущности | данные переиспользуются несколькими экранами |
| Композабл (`useUsers`) | одна и та же загрузка нужна в нескольких контейнерах |

Презентационный компонент не должен «дозагружать недостающее»: если ему не хватает данных, это ошибка контракта props, а не повод сходить в сеть.

## Где держать стор

Глобальный стор читает контейнер. Презентационный компонент может иметь локальное состояние (`isOpen`, `activeIndex`), но не должен зависеть от Pinia: иначе его нельзя переиспользовать и тестировать изолированно. Исключение — компоненты, которые по смыслу являются частью инфраструктуры (например, `ThemeToggle` с `useTheme`); это осознанное решение, а не привычка.

## Тестируемость

```ts
import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import UserList from './UserList.vue'

test('показывает пустое состояние и просит обновить', async () => {
  const wrapper = mount(UserList, {
    props: { users: [], selectedId: null, loading: false },
  })

  expect(wrapper.text()).toContain('Пользователей нет')
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('retry')).toHaveLength(1)
})
```

Контейнер тестируется интеграционно: настоящий Pinia, MSW на сетевой границе, проверка того, что данные дошли до ребёнка и событие вызвало действие. См. [[Component Testing]] и [[Testing Composables]].

## Когда разделение вредит

- **Тонкая обёртка.** Контейнер из пяти строк, который только прокидывает props, — лишний файл. Пока логики нет, пусть компонент сам читает стор.
- **Prop drilling.** Если презентационному компоненту нужно 12 props, а контейнер их просто передаёт, граница проведена не там.
- **Один сценарий использования.** Презентационность оправдана переиспользованием или сложной разметкой, а не сама по себе.
- **Слоты и композаблы.** Часто лучше вынести логику в `useUserList()` и оставить один компонент, чем плодить пару «контейнер + вид».
- **Слишком раннее решение.** На старте проекта данные ещё меняются; жёсткая граница заставляет переписывать два файла вместо одного.

Правило: разделяйте, когда компонент получает второго потребителя, когда разметка заметно сложнее логики или когда презентационную часть нужно показывать в Storybook без инфраструктуры.

## Связанное

- [[Props & One-Way Data Flow]]
- [[Component Events & Emits]]
- [[Component Testing]]
- [[Composables (Vue Core)]]
- [[Renderless Components]]
