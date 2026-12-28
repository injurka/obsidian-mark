---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/typescript
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# TypeScript with Vue

Vue написан на TypeScript и поставляет типы из коробки, но в SFC типы живут в «другом» файле — `.vue`. Поэтому цепочка всегда из трёх частей: `tsconfig` для компилятора, `env.d.ts` для глобалов Vite, и `vue-tsc`/IDE для проверки того, что внутри `<script setup>`.

> [!info] Актуально на декабрь 2026: Vue 3.5.47, TypeScript 7.0.2 (нативный Go-порт), vue-tsc / @vue/language-server 3.4.1.

Схема: от SFC и конфигов к проверке типов — макросы дают типы props, emit и слотов, tsconfig и env.d.ts закрывают остальное.

```mermaid
flowchart TD
  SFC["SFC: script setup"] --> MAC["макросы: defineProps, defineEmits, defineSlots"]
  MAC --> TYP["типы props, emits, слот-пропсов"]
  TYP --> TPL["проверка выражений шаблона"]
  CFG["tsconfig.app.json: include src и .vue"] --> BASE["@vue/tsconfig: bundler, verbatimModuleSyntax, strict"]
  ENV["env.d.ts: vite/client и ImportMetaEnv"] --> LS
  BASE --> LS["языковой сервер и vue-tsc"]
  TPL --> LS
  LS --> OK["типы сходятся"]
  LS --> ERR["диагностика: TS2307, TS2339, TS2589"]
```

## tsconfig: три файла вместо одного

`create-vue` раскладывает конфиг на project references: приложение, node-часть (vite.config, скрипты) и, при необходимости, тесты. У них разные глобалы — смешивать нельзя.

```json
// tsconfig.json — только ссылки на подпроекты
{
  "files": [],
  "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.app.json" }]
}
```

```json
// tsconfig.app.json
{
  "extends": "@vue/tsconfig/tsconfig.dom.json",
  "include": ["env.d.ts", "src/**/*", "src/**/*.vue"],
  "compilerOptions": {
    "composite": true,
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "paths": { "@/*": ["./src/*"] },
    "types": ["vite/client"],
    "jsx": "preserve",
    "jsxImportSource": "vue"
  }
}
```

`@vue/tsconfig` уже включает то, что важно для Vite:

| Опция | Значение | Почему |
|---|---|---|
| `moduleResolution` | `"bundler"` | импорты без расширений, `exports`-поле, как у бандлера |
| `verbatimModuleSyntax` | `true` | требует `import type`; суперсет `isolatedModules` |
| `isolatedModules` | `true` | каждый файл транслируется отдельно (Oxc/`vue-tsc`) |
| `noEmit` | `true` | типы проверяет `vue-tsc`, эмитит Vite |
| `strict` | `true` | без него `this` в Options API = `any` |
| `skipLibCheck` | `true` | не проверять типы зависимостей — иначе сборка развалится на чужом коде |

`jsx: "preserve"` + `jsxImportSource: "vue"` нужны только для TSX; для чистых SFC их можно не ставить.

## env.d.ts: глобалы Vite и свои переменные

```ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent
  export default component
}
```

> [!warning] Шим `*.vue` нужен только тем инструментам, которые не умеют SFC (голый `tsc`, некоторые редакторы). В проекте с `vue-tsc` он **вреден**: подменяет реальные типы компонента на `DefineComponent<...>` и убивает проверку props.

## defineProps: типизация и дефолты

```ts
interface Props {
  title: string
  items?: readonly string[]
  dense?: boolean
}

// Vue 3.5+: дефолты — обычный JS-синтаксис (reactive props destructure stable)
const { title, items = [], dense = false } = defineProps<Props>()
```

```ts
// Vue 3.4 и ниже: без destructure — только withDefaults
// мутабельные значения (массивы, объекты) задаются фабрикой
const props = withDefaults(defineProps<Props>(), { items: () => [], dense: false })
```

Деструктуринг с дефолтами в 3.5+ компилируется в обращения к `props`, поэтому реактивность не теряется. `withDefaults` остаётся валидным, но в новых проектах не нужен.

## defineEmits: именованные кортежи (3.3+)

```ts
const emit = defineEmits<{
  select: [value: string]        // именованный кортеж = читаемая подсказка
  close: []
}>()

emit('select', 'vue')   // ok
emit('select')          // ошибка: ожидается 1 аргумент
```

Старая форма `defineEmits<{ (e: 'select', v: string): void }>()` тоже работает, но кортежи короче и точнее.

## defineSlots и слот-пропсы

```ts
defineSlots<{
  default: (props: { item: string; index: number }) => unknown
  empty?: () => unknown
}>()
```

Без `defineSlots` тип слот-пропсов в шаблоне родителя — `any` (а при `noImplicitAny` — ошибка `Binding element implicitly has an 'any' type` в рекурсивных компонентах).

## provide / inject с InjectionKey

```ts
// keys.ts — тип ключа связывает провайдера и потребителя
import type { InjectionKey, Ref } from 'vue'

export const themeKey: InjectionKey<Ref<'light' | 'dark'>> = Symbol('theme')

// провайдер
provide(themeKey, ref<'light' | 'dark'>('light'))

// потребитель
const theme = inject(themeKey)
if (!theme) throw new Error('themeKey не предоставлен')
```

Ключ-строка теряет тип и ловит коллизии; `InjectionKey<T>` связывает тип значения у провайдера и потребителя.

## Вывод типов: что работает само

```ts
const count = ref(0)                        // Ref<number>
const user = ref<User | null>(null)         // Ref<User | null>
const ids = ref<string[]>([])               // Ref<string[]>
const state = reactive({ page: 1 })         // { page: number }
const el = useTemplateRef<HTMLInputElement>('input')  // Ref<HTMLInputElement | null>
```

Запомнить:

- `ref<User>()` даёт `Ref<User | undefined>`; нужен `null` — пиши `ref<User | null>(null)`.
- `reactive()` разворачивает вложенные `ref`, тип тоже (`UnwrapNestedRefs`); на больших объектах глубокая реактивность дорога — `shallowRef` + явный тип.
- Типы компонента: `InstanceType<typeof Child>`; для generic-компонентов — `ComponentExposed` из `vue-component-type-helpers`.

## Type-only imports

`verbatimModuleSyntax: true` требует явного `import type` (тип иначе «приедет» в рантайм):

```ts
import type { ComponentPublicInstance } from 'vue'
import { ref, type Ref } from 'vue'
```

## Типичные ошибки

| Ошибка | Причина | Лечение |
|---|---|---|
| `TS2307: Cannot find module './Foo.vue'` | нет `*.vue` в `include`, стоит шим-заглушка, не запущен `vue-tsc` | проверить `include`, убрать шим, перезапустить TS-сервер |
| `TS2339: Property 'x' does not exist on type ...` | ошибка в union/optional, иногда `ref` не развёрнут в шаблоне | сузить тип, `v-if`-гард, явный generic у `ref` |
| `TS2589: Type instantiation is excessively deep` | рекурсивные дженерики, глубокий `UnwrapRef` | `shallowRef`, явный тип вместо вывода |
| `TS7031: Binding element implicitly has 'any' type` | слот-пропсы без `defineSlots` | объявить слоты |

## Пример целиком

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'

interface Props { title: string; items?: readonly string[]; dense?: boolean }

const { title, items = [], dense = false } = defineProps<Props>()
const emit = defineEmits<{ select: [value: string]; close: [] }>()

const query = ref('')
const filtered = computed(() =>
  items.filter((i) => i.toLowerCase().includes(query.value.toLowerCase())),
)
</script>

<template>
  <section :class="{ dense }">
    <h2>{{ title }}</h2>
    <input v-model="query" type="search" />
    <button v-for="item in filtered" :key="item" @click="emit('select', item)">
      {{ item }}
    </button>
    <button @click="emit('close')">Закрыть</button>
  </section>
</template>
```

## Связанное

[[Vue Language Tools (Volar)]]
[[vue-tsc (Type Checking)]]
[[Generic Components]]
[[defineProps (Destructure & Defaults)]]
[[Vite & Rolldown]]
