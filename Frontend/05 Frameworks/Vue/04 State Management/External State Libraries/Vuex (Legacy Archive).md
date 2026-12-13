---
type: note
tags:
  - vue/state
  - vue/state/external
  - vue/legacy
level: middle
status: legacy
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vuex (legacy archive)

Vuex — стор первого поколения для Vue 2: единый store, мутации, модули с namespace. С 2022 года официальная рекомендация Vue — Pinia; Vuex остаётся в режиме поддержки (последний релиз — 4.1.0 для Vue 3), новых проектов на нём начинать не нужно. Эта заметка — для чтения и постепенной миграции старого кода.

> [!warning] Vuex не использовать в новых проектах. Официальная документация Vue и Vuex указывает Pinia как замену; Vuex 5 не выйдет — его идеи вошли в Pinia.

## История и статус

| Версия | Для чего | Статус |
|---|---|---|
| Vuex 1–2 | Vue 1–2, до 2017 | устарело |
| Vuex 3.6.2 | Vue 2.x | поддержка, Vue 2 EOL с 31.12.2023 |
| Vuex 4.1.0 | Vue 3 | последний релиз, режим поддержки |
| Vuex 5 | — | отменён, заменён Pinia |

Причины, по которым Vuex стал legacy:

- **Мутации как обязательный слой.** Любое изменение — это `commit('SET_X')`, даже если это `count++`. На практике это удваивало код и не давало гарантий: состояние всё равно можно было изменить напрямую.
- **Модули и namespace.** `namespaced: true`, строковые пути `'cart/ADD_ITEM'`, `rootState`, `rootGetters`, `createNamespacedHelpers` — типизация этого в TypeScript работала плохо.
- **Слабая типизация.** `commit`/`dispatch` принимали строку и `any`-payload; ошибки в имени экшена ловились в рантайме.
- **Один стор на приложение.** Code splitting требовал `registerModule`/`unregisterModule` вручную; в Pinia стор — обычный модуль, который подтягивается вместе с чанком.
- **SSR-боль.** Нужно было вручную заменять состояние и регистрировать модули на каждый запрос.

## Как выглядел Vuex

```ts
// store/modules/cart.ts
import type { Module } from 'vuex'
import type { RootState } from '@/store'

export interface CartItem {
  id: string
  title: string
  price: number
  qty: number
}

export const cart: Module<{ items: CartItem[] }, RootState> = {
  namespaced: true,

  state: () => ({ items: [] }),

  getters: {
    total: (state) => state.items.reduce((s, i) => s + i.price * i.qty, 0),
    count: (state) => state.items.reduce((n, i) => n + i.qty, 0),
  },

  mutations: {
    ADD(state, item: CartItem) {
      const existing = state.items.find((i) => i.id === item.id)
      if (existing) existing.qty += item.qty
      else state.items.push(item)
    },
    CLEAR(state) {
      state.items = []
    },
  },

  actions: {
    async add({ commit, dispatch }, item: CartItem) {
      commit('ADD', item)
      dispatch('analytics/track', { event: 'add_to_cart', id: item.id }, { root: true })
    },
  },
}
```

В компоненте:

```ts
import { mapGetters, mapActions } from 'vuex'

export default {
  computed: {
    ...mapGetters('cart', ['total', 'count']),
  },
  methods: {
    ...mapActions('cart', ['add']),
  },
}
```

## Таблица соответствий Vuex → Pinia

Схема: поток данных в Vuex и в Pinia рядом — слой мутаций и `commit` исчез, действие меняет состояние напрямую.

```mermaid
flowchart TD
  subgraph VUEX["Vuex"]
    V1["компонент"] -->|"dispatch"| V2["action"]
    V2 -->|"commit"| V3["mutation"]
    V3 --> V4["state"]
    V4 -->|"getters и render"| V1
  end
  subgraph PINIA["Pinia"]
    P1["компонент"] -->|"вызов store.act()"| P2["action"]
    P2 -->|"прямая мутация или $patch"| P3["state"]
    P3 -->|"computed и render"| P1
  end
  V3 -.->|"слой мутаций исчез"| P2
```

| Vuex | Pinia |
|---|---|
| `new Vuex.Store({ state, mutations, actions, getters, modules })` | `createPinia()` + `defineStore('id', ...)` |
| модуль + `namespaced: true` | отдельный стор, `$id` = имя модуля |
| `state: {}` (объект) | `state: () => ({})` / `ref()` |
| `mutations` + `commit('SET_X')` | прямое изменение или `$patch` внутри действия |
| `actions` + `dispatch('mod/act')` | вызов `store.act()` |
| `getters` | `getters` / `computed` |
| `rootState`, `rootGetters` | импорт другого стора внутри действия |
| `mapState` / `mapGetters` | `storeToRefs(store)` |
| `mapActions` / `mapMutations` | деструктуризация стора |
| `store.subscribe` | `store.$subscribe` |
| `store.subscribeAction` | `store.$onAction` |
| `store.replaceState()` | `pinia.state.value = ...` |
| `registerModule` / `unregisterModule` | не нужен: стор создаётся при первом `useStore()` |
| `createNamespacedHelpers` | нет аналога |
| плагины Vuex (`store.subscribe` внутри) | плагины Pinia (`pinia.use`) |
| `this.$store` | `useStore()` / `mapStores` в Options API |

## Тот же стор на Pinia

```ts
// stores/cart.ts
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useAnalyticsStore } from './analytics'

export interface CartItem {
  id: string
  title: string
  price: number
  qty: number
}

export const useCartStore = defineStore('cart', () => {
  const items = ref<CartItem[]>([])

  const total = computed(() => items.value.reduce((s, i) => s + i.price * i.qty, 0))
  const count = computed(() => items.value.reduce((n, i) => n + i.qty, 0))

  function add(item: CartItem) {
    const existing = items.value.find((i) => i.id === item.id)
    if (existing) existing.qty += item.qty
    else items.value.push(item)
    useAnalyticsStore().track({ event: 'add_to_cart', id: item.id })
  }

  function clear() {
    items.value = []
  }

  return { items, total, count, add, clear }
})
```

Мутаций нет — изменение делается внутри действия, devtools всё равно показывает каждую правку и таймлайн.

## Стратегия миграции

1. **Зафиксируйте поведение тестами.** Сторы Vuex часто покрыты слабо; перед переносом нужны юнит-тесты на getters/actions или хотя бы e2e-сценарии.
2. **Начните с листовых модулей.** Те, что не зависят от других и не читают `rootState`, переносятся почти механически.
3. **Один домен — один источник истины.** Нельзя, чтобы `cart` одновременно жил в Vuex и в Pinia: компоненты начнут читать разные данные.
4. **Переключайте потребителей пачками.** Сначала стор, потом все `mapState`/`mapGetters` в его домене, потом удаление модуля.
5. **`rootState`/`rootGetters`** заменяются импортом стора; циклические зависимости разрываются ленивым вызовом внутри действия.
6. **Плагины и SSR переносите последними** — они затрагивают всё приложение.

```ts
// ❌ два источника истины на время «полумиграции»
const totalVuex = useStore().getters['cart/total']
const totalPinia = useCartStore().total
```

> [!tip] Промежуточный мост: оберните Vuex-модуль композаблом `useLegacyCart()`, который внутри читает `store.getters`, а снаружи отдаёт тот же интерфейс, что будущий Pinia-стор. Тогда компоненты можно перевести до замены реализации.

## Что делать со старым кодом

| Ситуация | Действие |
|---|---|
| Приложение на Vue 2 / Vuex 3 | не мигрировать код, планировать обновление до Vue 3 целиком |
| Vue 3 + Vuex 4, проект живой | переносить по домену, новые фичи — сразу на Pinia |
| Vue 3 + Vuex 4, проект в поддержке | заморозить Vuex, не добавлять модули, документировать |
| Vuex только для одного-двух значений | заменить на `provide`/`inject` или Pinia за день |
| Много `mapGetters` в Options API | `mapStores`/`storeToRefs` или постепенный перевод на `<script setup>` |

Массовый переписывающий рефакторинг «пока не поздно» почти всегда дороже, чем точечная миграция доменов по мере их изменения. Vuex 4 работает на Vue 3 и не ломается от того, что рядом появилась Pinia: обе библиотеки могут сосуществовать в одном приложении.

## Чего не делать

- Не подключать Vuex в новый проект «потому что я его знаю» — экосистема (плагины, devtools-туториалы, примеры, SSR-модули) уже на Pinia.
- Не переносить мутации один к одному (`SET_ITEMS`, `PUSH_ITEM`) — это церемония без пользы.
- Не оставлять `namespaced`-пути в строках после миграции: они не типизируются и не проверяются.
- Не держать `$store` в `globalProperties` как замену нормальному импорту: в Vapor Mode (3.6 RC) `app.config.globalProperties` не поддерживается.

## Связанное

- [[Pinia]]
- [[Option Stores vs Setup Stores]]
- [[State Management Patterns]]
- [[Vue 2 to Vue 3 Migration]]
- [[State, Getters & Actions]]
