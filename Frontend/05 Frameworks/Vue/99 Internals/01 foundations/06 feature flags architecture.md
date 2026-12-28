---
type: internal
tags:
  - vue/internals
  - vue/internals/foundations
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Feature Flags Architecture

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · compatConfig.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/compat/compatConfig.ts). Листинги упрощены для разбора.

**Концепция и Архитектура (Mental Model)**

- **Флаги:** `__VUE_OPTIONS_API__`, `__VUE_PROD_DEVTOOLS__`, `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`, `__COMPAT__` — глобальные константы, подставляемые бандлером (`define` в `vite.config.ts`).
- **Единственная точка ветвления Options API** — `finishComponentSetup`: `if (__VUE_OPTIONS_API__ && !(__COMPAT__ && …)) applyOptions(instance)`.
- **Порядок:** `setup()` вызывается раньше `applyOptions`; при выключенном флаге `data`/`methods`/`watch` не инициализируются вовсе — компонент на Options API теряет состояние без ошибки.
- **`__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`** включает в prod полные тексты hydration-ошибок; по умолчанию остаётся короткое сообщение.
- **Инвариант:** флаг обязан быть статически известен на этапе сборки (`if (false)`), иначе DCE не сработает и `applyOptions` останется в бандле.

**Визуализация (Mermaid)**

```mermaid
flowchart TD
    Config["Vite / Webpack Config<br/>(define: { __VUE_OPTIONS_API__: false })"] --> Bundler

    subgraph Vue_Core [Vue Runtime Core]
        CompAPI["Composition API<br/>(setup(), ref, reactive)"]
        OptAPI["Options API<br/>(applyOptions())"]
        Flags{"if (__VUE_OPTIONS_API__)"}

        Flags -->|True - Default| OptAPI
        Flags -.->|False - Dead Code| OptAPI_Dropped["Options API (Dropped)"]
    end

    Bundler --> Vue_Core
    Vue_Core --> FinalBundle["Optimized Bundle<br/>(Only Composition API)"]
```

**Ссылки на исходный код**

- [`packages/runtime-core/src/compat/compatConfig.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/compat/compatConfig.ts) (Настройки совместимости)
- [`packages/runtime-core/src/componentOptions.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentOptions.ts) (Метод `applyOptions`, где парсятся `data`, `methods` и т.д.)
- Глобальные декларации типов (`global.d.ts` для `__VUE_OPTIONS_API__`, `__VUE_PROD_DEVTOOLS__`, `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`)
- Канон темы: [[Reactivity in Depth]]

**Разбор реализации (Code Deep Dive)**

В исходном коде `runtime-core` логика инициализации компонента разделена. В функции `setupStatefulComponent` сначала выполняется функция `setup` (Composition API), а затем применяется Options API:

```typescript
// packages/runtime-core/src/component.ts (упрощено)
export function setupStatefulComponent(instance: ComponentInternalInstance, isSSR: boolean) {
  const Component = instance.type
  const { setup } = Component

  // 1. Инициализация Composition API
  if (setup) {
    const setupResult = callWithErrorHandling(setup, instance, ...)
    handleSetupResult(instance, setupResult, isSSR)
  } else {
    finishComponentSetup(instance, isSSR)
  }
}

export function finishComponentSetup(instance: ComponentInternalInstance, isSSR: boolean) {
  const Component = instance.type

  // 2. Инициализация Options API оборачивается во Feature Flag
  if (__VUE_OPTIONS_API__ && !(__COMPAT__ && ...)) {
    applyOptions(instance) // Эта огромная функция парсит data, methods, watch и т.д.
  }
}
```

Если в конфигурации `vite.config.ts` вы задаете:
```typescript
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  define: {
    __VUE_OPTIONS_API__: false, // Отключаем Options API
    __VUE_PROD_DEVTOOLS__: false // Отключаем Devtools в проде
  }
})
```

Бандлер (esbuild/Terser) превратит условие `if (__VUE_OPTIONS_API__)` в `if (false)` и полностью вырежет функцию `applyOptions` из бандла, сэкономив драгоценные килобайты.

**Оптимизации и Edge Cases (Подводные камни)**

1.  **Постепенная миграция (Graceful Degradation):** По умолчанию `__VUE_OPTIONS_API__` установлено в `true`. Это гарантирует, что миллионы существующих Vue-проектов не сломаются при обновлении. Оптимизация является опциональной (Opt-in) для продвинутых команд.
2.  **Зависимость библиотек от флагов:** Если вы отключаете Options API (`false`), вы должны быть уверены на 100%, что ни одна из используемых вами UI-библиотек (например, Vuetify или старые версии компонентов) не использует `data` или `methods` под капотом. Если библиотека скомпилирована в бандл, который полагается на Options API, а в вашем рантайме он отключен, компонент просто не отрендерится или упадет с ошибкой (инициализация стейта будет пропущена).
3.  **Гибкость Hydration Mismatch Details:** В Vue 3.4+ был добавлен флаг `__VUE_PROD_HYDRATION_MISMATCH_DETAILS__`. Ошибки гидратации (SSR mismatch) очень сложны в отладке. По умолчанию в продакшене Vue просто пишет `Hydration Mismatch`, экономя место на огромных строках с объяснениями. Если вам нужно отладить гидратацию на живом проде, вы можете включить этот флаг в конфиге, и Vue заинлайнит полные тексты ошибок в Prod-бандл.
