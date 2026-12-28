---
type: internal
tags:
  - vue/internals
  - vue/internals/tooling
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# TypeScript Internal Setup

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · ref.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## От импорта в редакторе к типам опубликованного пакета

В редакторе `@vue/reactivity` ведёт к TypeScript-исходнику в монорепозитории. После установки Vue в чистый проект потребитель видит декларации из npm-пакета. Если имя работает только в репозитории Vue, проверять нужно обе стороны этой границы.

## Схема сборки деклараций

```mermaid
flowchart LR
  A["tsconfig.json и paths"] --> B["Проверка кода в репозитории"]
  A --> C["tsconfig.build.json"]
  C --> D["tsc · только декларации"] --> E["rollup-plugin-dts"]
  E --> F["Декларации в dist"] --> G["Проверка глазами потребителя"]
```

В версии 3.5.47 корневой проект использует `strict`, `moduleResolution: "bundler"` и перенаправление `@vue/*` на `./packages/*/src`. Включение `composite` само по себе не создаёт граф Project References. В этой конфигурации исходники нескольких пакетов входят в общий проект.

## Что запускается при выпуске

1. В [package.json](https://github.com/vuejs/core/blob/v3.5.47/package.json) сценарий `check` отвечает за проверку без генерации файлов.
2. `build-dts` сначала запускает TypeScript с [tsconfig.build.json](https://github.com/vuejs/core/blob/v3.5.47/tsconfig.build.json) и `--noCheck`. В конфиге включены `emitDeclarationOnly` и `stripInternal`. Полученные декларации ещё нужно собрать и проверить.
3. [rollup.dts.config.js](https://github.com/vuejs/core/blob/v3.5.47/rollup.dts.config.js) использует `rollup-plugin-dts`. Отдельная команда `test-dts-only` проверяет тесты собранных типов и исходников.

## Проверка на одном типе

```ts
import { ref, type Ref } from 'vue'
const price: Ref<number> = ref(4900)
price.value = 4500
// @ts-expect-error строка не соответствует числовой цене
price.value = '4500'
```

Если строковое присваивание неожиданно разрешено, ожидаемая ошибка исчезнет, а компилятор сообщит о неиспользованной директиве. Проверьте, где разрешился импорт, какую версию пакета видит потребитель и не потерялся ли тип на границе публикации.

Точки входа в исходники — [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts) и [`packages/vue/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/src/index.ts). Конфигурация внутренних путей находится в [tsconfig.json](https://github.com/vuejs/core/blob/v3.5.47/tsconfig.json).

[[02 rollup build pipeline]] · [[Monorepo (pnpm workspace, Turborepo)]]
