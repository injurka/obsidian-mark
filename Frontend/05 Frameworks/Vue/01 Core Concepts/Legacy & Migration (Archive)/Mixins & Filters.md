---
type: note
tags:
  - vue/core
  - vue/legacy
level: middle
status: legacy
verified: 2026-12-13
vue_version: "3.5.47"
---

# Mixins & Filters

Две механики Vue 2, которых в Vue 3 либо нет, либо они оставлены только для совместимости. **Миксины** (`mixins`) всё ещё работают в Vue 3, но официально не рекомендуются: их заменили композаблы. **Фильтры** (`filters`, `Vue.filter`, синтаксис `|`) удалены полностью — шаблон с `|` в Vue 3 молча вычислит побитовое ИЛИ.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode). Vue 2 — EOL с 31.12.2023 (последняя 2.7.16). Фильтры удалены в Vue 3.0; миксины поддерживаются только для миграции и экосистемных библиотек.

## Миксины: что это было

Миксин — объект с опциями компонента (`data`, `computed`, `methods`, хуки), который подмешивается в компонент. Во Vue 2 это был основной способ вынести общую логику: другого механизма не существовало.

```ts
// Vue 2, исторический код
export const mouseMixin = {
  data() {
    return { x: 0, y: 0 }
  },
  mounted() {
    window.addEventListener('mousemove', this.update)
  },
  beforeDestroy() {
    window.removeEventListener('mousemove', this.update)
  },
  methods: {
    update(event: MouseEvent) {
      this.x = event.pageX
      this.y = event.pageY
    },
  },
}
```

```ts
// Vue 2, исторический код
export default {
  mixins: [mouseMixin, loggerMixin],
  // откуда взялись x, y и update — видно только по исходникам миксинов
}
```

Слияние опций: `data` и `methods` мержатся, при конфликте побеждает компонент; одноимённые хуки собираются в массив и вызываются по порядку — сначала миксин, потом компонент. Порядок зависит от порядка в массиве `mixins`, и это ещё одна скрытая зависимость.

Глобальный миксин применяется ко **всем** компонентам приложения, включая сторонние:

```ts
// Vue 2, исторический код
Vue.mixin({
  created() {
    this.$track('page-view')
  },
})
```

## Почему миксины не рекомендуются

| Проблема | Что происходит на практике |
|---|---|
| Неясный источник свойств | в шаблоне `x`, `loading`, `format` — непонятно, какой миксин их дал |
| Коллизии имён | два миксина пишут в `loading`; победитель зависит от порядка подключения |
| Неявная связь | миксины общаются через общие ключи `this`, а не через аргументы |
| Нет параметров | поведение нельзя настроить: только переопределить метод в компоненте |
| Типизация | вывод типов для `this` в миксинах ломается, TS не видит добавленных полей |
| Глобальный миксин | задевает сторонние компоненты и библиотеки, отладить почти невозможно |
| Vapor Mode | Options API в 3.6 RC не поддерживается, значит миксины там не работают |

Документация Vue 3 формулирует прямо: «Use of mixins, especially global mixins, should be avoided in application code». `extends` устроен почти так же, как `mixins` (родитель считается первым миксином), и несёт те же проблемы.

## Таблица «миксин → композабл»

| Миксин (Vue 2) | Композабл (Vue 3) |
|---|---|
| `data() { return { x: 0 } }` | `const x = ref(0)` внутри `useX()` |
| `computed: { double() {} }` | `const double = computed(() => ...)` |
| `methods: { update() {} }` | обычная функция, возвращаемая из композабла |
| `created` / `mounted` | `onMounted` / `onBeforeMount` внутри композабла |
| `beforeDestroy` / `destroyed` | `onScopeDispose` (или `onUnmounted`) |
| `watch: { id() {} }` | `watch(id, ...)` внутри композабла |
| настройка поведения | аргументы функции: `useMouse({ target })` |
| `Vue.mixin()` глобально | `app.provide()`, плагин или импорт утилиты |
| `this.$refs.input` | `useTemplateRef('input')` (3.5+) |
| слияние опций | явная композиция: вернули значение и передали дальше |

Схема: соответствие механизмов Vue 2 и Vue 3 при переносе логики.

```mermaid
flowchart LR
    A["data() в миксине"] --> A1["ref внутри useX"]
    B["methods"] --> B1["функции из useX"]
    C["created и mounted"] --> C1["onMounted и onScopeDispose"]
    D["filters: currency"] --> D1["computed или formatPrice"]
    E["Vue.mixin глобальный"] --> E1["app.provide или импорт"]
    F["this.refs.input"] --> F1["useTemplateRef"]
```

## Пример до и после

```ts
// ❌ Vue 2: логика спрятана в миксине, параметров нет
export default {
  mixins: [mouseMixin],
  template: '<p>Курсор: {{ x }}, {{ y }}</p>',
}
```

```ts
// ✅ Vue 3: логика — функция, параметры — аргументы, источник — деструктуринг
const { x, y } = useMouse()
```

Композабл возвращает ровно то, что нужно компоненту, и это видно в одной строке. Конфликт имён решается переименованием при деструктуринге: `const { x: mouseX } = useMouse()`.

## Фильтры: что это было

Фильтр — функция форматирования, которую можно было применять в интерполяции и `v-bind` через `|`. Регистрировался локально (`filters`) или глобально (`Vue.filter`), поддерживал аргументы и цепочки.

```vue
<!-- Vue 2, исторический код -->
<template>
  <p>{{ price | currency('RUB') }}</p>
  <time :title="createdAt | dateTime">{{ createdAt | dateTime }}</time>
</template>

<script>
export default {
  filters: {
    currency(value, code) {
      return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: code }).format(value)
    },
    dateTime: (value) => new Date(value).toLocaleString('ru-RU'),
  },
}
</script>
```

```ts
// Vue 2, исторический код
Vue.filter('currency', (value, code) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: code }).format(value))
```

Ограничения были и тогда: фильтры работали только в mustache-интерполяции и `v-bind`, не работали в `v-model` и `v-on`, не имели доступа к `this`, плохо типизировались и выполнялись на каждом рендере.

## Почему удалены и что вместо

В Vue 3 фильтров нет: выражения в шаблоне — обычный JavaScript, а `|` — побитовое ИЛИ. Ошибки не будет, будет неверный результат.

```vue
<script setup lang="ts">
const price = ref(1234.5)
</script>

<template>
  <!-- ❌ отрендерит число: price | undefined приводится к побитовому ИЛИ -->
  <p>{{ price | currency }}</p>
</template>
```

```ts
// ✅ вычисляемое значение: типобезопасно и кэшируется
import { computed, ref } from 'vue'
import { formatPrice } from '@/utils/format'

const price = ref(1234.5)
const formattedPrice = computed(() => formatPrice(price.value, 'RUB'))
```

| Vue 2 | Vue 3 |
|---|---|
| `{{ price \| currency }}` | `{{ formattedPrice }}` + `computed` |
| `filters: { currency }` | утилита `formatPrice` в модуле или `computed` |
| `Vue.filter('currency', fn)` | импорт функции; в крайнем случае `app.config.globalProperties.$format` |
| цепочка `a \| f \| g` | `g(f(a))` или одно `computed` |
| фильтр с аргументами | обычная функция с аргументами |
| глобальные фильтры в шаблонах | явный импорт в `<script setup>` |

`app.config.globalProperties.$format` работает, но прячет зависимость и недоступен в Vapor-компонентах — использовать только как временный мост.

## Стратегия миграции

1. **Инвентаризация.** Поиск по репозиторию: `mixins:`, `Vue.mixin`, `filters:`, `Vue.filter`, `|` в шаблонах. Отдельно — глобальные миксины: они меняют поведение всех компонентов.
2. **Сначала глобальные миксины.** Их заменяют плагином с `app.provide()` или импортируемой утилитой; это снимает самый большой радиус поражения.
3. **Каждый миксин → `useX()`.** `data` → `ref`, `methods` → функции, `mounted` → `onMounted`, `beforeDestroy` → `onScopeDispose`, `watch` → `watch`, `this.$refs` → `useTemplateRef`.
4. **Заменить `mixins: [a, b]`** на вызовы композаблов в `<script setup>`; конфликтующие имена переименовать при деструктуринге.
5. **Фильтры → `computed`/методы/утилиты.** Локальные фильтры почти всегда становятся `computed`; глобальные — функциями в `utils/format.ts`.
6. **Проверить через `@vue/compat`.** Сборка совместимости с `MODE: 2` эмулирует старое поведение; для фильтров есть флаги `FILTERS` (runtime) и `COMPILER_FILTERS` (компилятор). Это мост для миграции, а не целевое состояние.
7. **Удалить миксины и фильтры**, прогнать тесты и визуальную регрессию: порядок хуков и форматирование — типичные места расхождений.

## Связанное

- [[Composables (Vue Core)]] — чем миксины заменяются по существу.
- [[Vue 2 to Vue 3 Migration]] — общий план перехода и breaking changes.
- [[Options API (Classic)]] — где ещё встречается исторический синтаксис.
- [[Composition API (Modern)]] — рекомендуемый стиль кода.
- [[Vapor Mode (No Virtual DOM)]] — почему в Vapor Options API и миксины недоступны.
