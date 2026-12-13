---
type: hub
tags:
  - vue/core
  - vue/core/essentials
  - vue/core/api-styles
level: basic
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# API Styles

Vue 3 поддерживает два стиля описания компонента: **Composition API** (функции, `setup`, композаблы) и **Options API** (объект опций с `data`, `methods`, `computed`). Оба работают на одном рантайме и могут смешиваться в одном компоненте; разница — в том, как организован код, а не в возможностях фреймворка.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode — Options API не поддерживается).

## Дети раздела

- [[Composition API (Modern)]] — рекомендуемый стиль: `ref`, `reactive`, `computed`, `watch`, композаблы, `<script setup>`. Логика группируется по смыслу, а не по типу опции.
- [[Options API (Classic)]] — стиль Vue 2: `data`, `props`, `methods`, `computed`, `watch`, хуки жизненного цикла как опции. Читается линейно, но плохо масштабируется на большие компоненты.
- [[setup() function]] — мост между стилями: точка входа Composition API внутри объекта опций. Нужен для HOC, render-функций и постепенной миграции.

## Сравнение

| Критерий | Composition API | Options API |
|---|---|---|
| Точка входа | `setup()` / `<script setup>` | объект `export default {}` |
| Группировка кода | По фиче (всё про корзину рядом) | По типу (все методы вместе) |
| Переиспользование | Композаблы — обычные функции | Миксины, HOC, render props |
| Типизация | Прямая, без `this` | Через `defineComponent`, `this` как `any` без strict |
| Доступ к другим опциям | Нет `this` | `this` — экземпляр компонента |
| Кривая входа | Круче: нужны `ref.value`, композаблы | Плоская: знакомо после Vue 2 |
| Деревошихинг | Лучше: импортируются только нужные API | Хуже: опции живут в объекте |
| Масштабирование | Хорошо: логика выносится в композаблы | Плохо: компоненты растут вертикально |

## Что выбрать

- **Новый код** — Composition API и `<script setup lang="ts">`. Это дефолт экосистемы: документация, генераторы, примеры.
- **Существующий проект на Options API** — не переписывать ради переписывания. Мигрируйте компоненты по мере изменений; `setup()` можно добавить в объект опций рядом с `data` и `methods`.
- **Библиотека компонентов** — Composition API плюс `defineComponent`/`defineExpose` для стабильного публичного контракта.
- **HOC и программный рендер** — `setup()` с возвратом render-функции, см. [[setup() function]].

## Смешивание стилей

В одном компоненте можно использовать `setup()` и опции одновременно. `setup()` выполняется до создания экземпляра, его возврат доступен в `this` и шаблоне:

```vue
<script lang="ts">
import { defineComponent, ref } from 'vue'

export default defineComponent({
  data() {
    return { legacyCounter: 0 }
  },
  setup() {
    const modernCounter = ref(0)
    return { modernCounter }
  },
})
</script>
```

> [!warning] Не тащите `this` в `setup()` — его там нет. И не смешивайте два источника истины для одного состояния: выберите один стиль на компонент.

## Связанное

[[Essentials (Vue)]] · [[Reactivity System]] · [[script setup]] · [[Components (Vue)]] · [[Vue 2 to Vue 3 Migration]]
