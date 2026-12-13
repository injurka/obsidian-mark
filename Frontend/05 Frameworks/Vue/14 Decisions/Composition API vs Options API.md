---
type: decision
tags:
  - vue/decision
  - vue/core/api-styles
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Решение: Composition API vs Options API

Оба API живут в одном рантайме Vue 3.5.47 и дают одинаковый результат на экране; разница — в том, как код организуется, типизируется, переиспользуется и минифицируется. Для нового кода дефолт — `<script setup lang="ts">`, Options API остаётся для legacy-компонентов и точечных исключений.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). Options API **не поддерживается в Vapor Mode** (Vue 3.6 RC) — для новых компонентов это дополнительный аргумент в пользу `<script setup>`.

Схема: развилка начинается с вопроса «новый код или правка существующего», а общая логика всегда выносится в composable до переписывания компонента — иначе миграция превращается в переписывание всего сразу.

```mermaid
flowchart TD
  S["пишем новый<br/>компонент?"] -->|"да"| A["script setup lang=ts"]
  S -->|"нет"| B["правка косметическая?"]
  B -->|"да"| C["оставить Options API"]
  B -->|"нет"| D["логика повторяется<br/>в двух и более местах?"]
  D -->|"да"| E["сначала composable,<br/>затем миграция"]
  D -->|"нет"| F["переводить компонент<br/>целиком"]
```

## Контекст

Options API — объект с фиксированными секциями: `data`, `computed`, `methods`, `watch`, хуки жизненного цикла. Vue сам связывает их через `this` и проксирует на экземпляр компонента. Это читается линейно, пока компонент маленький: всё про одну сущность лежит рядом.

Composition API — функции, вызываемые в `setup`: `ref`, `computed`, `watch`, `onMounted`. Секций нет, порядок задаёт автор. `<script setup>` компилируется в render-функцию, вшитую в ту же область видимости, поэтому шаблон обращается к переменным напрямую, без прокси экземпляра.

Практические следствия, которые и решают выбор:

- **Типизация.** В `<script setup>` `defineProps<{ id: string }>()` даёт точный тип без `PropType`; в Options API `this` типизируется через `defineComponent` и остаётся приблизительным.
- **Переиспользование.** Единица переиспользования в Composition — функция (`useX`), в Options — mixin: неявный, с молчаливым слиянием и конфликтами имён.
- **Минификация.** В `<script setup>` имена локальных переменных сокращаются; имена свойств в Options-объекте — нет, потому что к ним обращаются по строке.
- **Vapor.** `<script setup vapor>` — единственная поддерживаемая форма (3.6 RC); Options API в Vapor не работает.

## Критерии

| Критерий | Composition API (`<script setup>`) | Options API |
|---|---|---|
| Типизация props и состояния | полная, из коробки | через `defineComponent` и `PropType`, приблизительная |
| Переиспользование логики | composable-функции | mixins, глобальные mixins |
| Конфликты имён | явные, на уровне импортов | молчаливое слияние, последний выигрывает |
| Минификация | имена переменных сокращаются | имена опций остаются строками |
| Размер рантайма шаблона | меньше: нет прокси экземпляра | больше: доступ к состоянию через `this` |
| Читаемость до 150 строк | зависит от дисциплины | структура навязана, читается легко |
| Читаемость после 300 строк | требует деления на composables | логика одной фичи размазана по секциям |
| Тестирование логики | функция тестируется без монтирования | нужен экземпляр или `mount` |
| DevTools | видно составные части | видно `data`/`computed`/`props` |
| Кривая обучения | нужно понять реактивность и `ref.value` | ниже: `this` знаком по Vue 2 |
| Vapor Mode (3.6 RC) | поддерживается | не поддерживается |

## Стоимость и риски

### Composition API

- **Порог входа.** Нужно понимать `ref` против `reactive`, потерю реактивности при деструктуризации, порядок объявления и то, что `setup` выполняется до монтирования.
- **Свобода без структуры.** Легко получить 400 строк подряд: секций нет, делить обязан автор. Лечится правилом «один компонент — не больше двух-трёх `use*`-вызовов».
- **Проектирование composables.** Ключи `provide`/`inject` через `Symbol`, возврат рефов, очистка в `onScopeDispose`, отсутствие утечек — это отдельный навык.
- **Плюсы.** Точная типизация, лучше минификация и tree-shaking, переиспользование без mixin'ов, совместимость с Vapor, логика тестируется без DOM.

### Options API

- **`this`.** Типизация слабее, рефакторинг требует ручной сверки; `this` в стрелочных функциях теряется.
- **Миксины.** Не видно, откуда взялось свойство; два миксина с одним методом дают молчаливый конфликт; глобальный `app.mixin()` протекает во все компоненты.
- **Размазанная фича.** Одна функция живёт в `data`, `computed`, `watch`, `methods` и трёх хуках — читать приходится пять раз.
- **Нет Vapor.** В 3.6 RC Options API не поддерживается; регион на Vapor потребует переписать компонент.
- **Плюсы.** Низкий порог, навязанная структура, огромный объём примеров и legacy-кода, мелкие презентационные компоненты читаются быстро.

## Когда НЕ использовать

### Composition API — не использовать, если

- весь проект на Options API и правка одного компонента создаст два стиля в одном файле — сначала договоритесь о границе;
- компонент — чистый шаблон без состояния и логики (тогда он и не нужен: хватает props и слотов);
- команда ещё не прошла обучение, а сроки горят: переход делается на новых файлах, а не на всём проекте сразу.

### Options API — не использовать, если

- это новый код: любой новый компонент пишется на `<script setup lang="ts">`;
- логика повторяется в двух и более компонентах — нужен composable, а не mixin;
- компонент планируется в Vapor-регионе (3.6 RC);
- нужна точная типизация props, emits и слотов (`defineProps`, `defineEmits`, `defineSlots`);
- компонент — часть библиотеки: публичный API удобнее описывать через `defineExpose` и типизированные emits.

## Рекомендация по сценариям

| Сценарий | Выбор | Почему |
|---|---|---|
| Новый компонент приложения | Composition | типизация, tree-shaking, Vapor-ready |
| Библиотека или дизайн-система | Composition плюс `defineExpose` | публичный API явный, тесты composables |
| Legacy-компонент без правок | Options | не трогать работающий код |
| Legacy-компонент с правкой | Composition, если меньше 200 строк и есть тесты | иначе правка дороже выгоды |
| Повторяющаяся логика (поиск, пагинация, формы) | composable | явные зависимости, нет конфликтов имён |
| Глобальный плагин-миксин | composable плюс `provide` | не протекает во все компоненты |
| Мелкий презентационный компонент | Composition | одинаково коротко, но типизировано |
| Vapor-регион (3.6 RC, не для продакшена) | только Composition | Options API не поддержан |
| Команда на Vue 2 | Options для старых файлов, Composition для новых | миграция по файлам, не по проекту |

## План перехода

Миграция идёт от общего к частному: сначала переиспользуемая логика, потом компоненты.

- [ ] Зафиксировать правило в ESLint: `vue/component-api-style: ['error', ['script-setup']]` для новых файлов (плагин `eslint-plugin-vue` 10.13.0).
- [ ] Найти mixins: `rg "mixins:" src` и `rg "app\\.mixin" src`. Каждый mixin превращается в composable до правки компонентов.
- [ ] Составить таблицу соответствия хуков и не отступать от неё.
- [ ] Переводить компоненты по одному, начиная с листовых (без детей) и самых мелких.
- [ ] Заменить шаблонные рефы: `this.$refs.form` → `useTemplateRef('form')` (Vue 3.5+).
- [ ] Сохранить имя компонента для `KeepAlive` и DevTools: `defineOptions({ name: 'UserCard' })`.
- [ ] Проверить типы: `vue-tsc --noEmit` (vue-tsc 3.4.1) до и после каждого пакета файлов.
- [ ] Прогнать тесты; если тестов нет — сначала тест на поведение, потом миграция.

Соответствие Options → Composition:

| Options API | Composition API |
|---|---|
| `data()` | `ref` / `reactive` |
| `computed` | `computed` |
| `watch` | `watch` / `watchEffect` |
| `methods` | обычные функции в `setup` |
| `created` | тело `setup` |
| `mounted` | `onMounted` |
| `beforeUnmount` | `onBeforeUnmount` |
| `this.$emit` | `defineEmits` |
| `this.$attrs` | `useAttrs()` |
| `mixins` | composable-функция |

Один и тот же поиск с дебаунсом. Mixin скрывает зависимости:

```js
// ❌ mixin: откуда взялись query, results и isPending — в компоненте не видно
export const searchMixin = {
  data: () => ({ query: '', results: [], isPending: false }),
  watch: { query: 'runSearch' },
  methods: {
    async runSearch() {
      this.isPending = true
      this.results = await fetchResults(this.query)
      this.isPending = false
    },
  },
}
```

Composable возвращает ровно то, что нужно компоненту, и убирает за собой:

```ts
// composables/useSearch.ts
import { ref, watch, onScopeDispose } from 'vue'

export function useSearch<T>(
  fetcher: (query: string, signal: AbortSignal) => Promise<T[]>,
  delay = 300,
) {
  const query = ref('')
  const results = ref<T[]>([])
  const isPending = ref(false)

  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined

  watch(query, (value) => {
    clearTimeout(timer)
    timer = setTimeout(async () => {
      controller?.abort()
      controller = new AbortController()
      isPending.value = true
      try {
        results.value = await fetcher(value, controller.signal)
      } finally {
        isPending.value = false
      }
    }, delay)
  })

  // очистка при размонтировании компонента и при остановке scope в тестах
  onScopeDispose(() => {
    clearTimeout(timer)
    controller?.abort()
  })

  return { query, results, isPending }
}
```

В компоненте видно все зависимости сразу:

```vue
<script setup lang="ts">
import { useSearch } from '@/composables/useSearch'
import { searchUsers } from '@/api/users'

const { query, results, isPending } = useSearch(searchUsers)
</script>
```

## Что проверить в своём проекте

| Проверка | Команда или признак | Что делать |
|---|---|---|
| Сколько компонентов на Options API | `rg -c "export default \\{" src` | новые — только Composition |
| Есть ли mixins | `rg "mixins:" src` | выносить в composables |
| Есть ли глобальные миксины | `rg "app\\.mixin" src` | заменить на `provide` или composable |
| Строгий ли TypeScript | `strict` в `tsconfig.json` | без него выгода Composition теряется |
| Есть ли `this.$refs` | `rg "\\$refs" src` | `useTemplateRef` |
| Планируется ли Vapor | `<script setup vapor>` в 3.6 RC | только Composition |

## Связанное

- [[Composition API (Modern)]] — основной API: `setup`, макросы, правила.
- [[Options API (Classic)]] — устройство и границы применимости.
- [[Mixins & Filters]] — почему mixin'ы считаются legacy и чем их заменить.
- [[Testing Composables]] — как тестировать логику без монтирования компонента.
- [[Vapor Mode (No Virtual DOM)]] — почему Vapor требует `<script setup>`.
