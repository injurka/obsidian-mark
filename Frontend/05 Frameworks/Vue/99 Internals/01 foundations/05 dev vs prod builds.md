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

# Dev vs. Prod Builds (Окружения)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · global.d.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/global.d.ts). Листинги упрощены для разбора.

**Концепция и Архитектура (Mental Model)**

- **Флаги-константы:** `__DEV__`, `__TEST__`, `__BROWSER__`, `__COMPAT__` объявлены в `global.d.ts` и подставляются на сборке через `@rollup/plugin-replace` (`define` в Vite).
- **DCE:** после замены остаётся `if (false) { … }`, который Terser/esbuild вырезает целиком — `warn()`, проверки пропсов и Devtools-хуки в prod-бандл не попадают.
- **Матрица артефактов** (`scripts/build.js`): `*.global.js` / `*.global.prod.js`, `*.esm-browser.js` / `*.esm-browser.prod.js`, `*.esm-bundler.js`, `*.cjs.js` — с разными значениями флагов.
- **`esm-browser` без `process.env`:** `__DEV__` подставлен константой, поэтому dev- и prod-версии — отдельные файлы.
- **В dev-ветках** VNode замораживается (`Object.preventExtensions`) и валидируется; в prod этих вызовов нет — `Object.freeze` даёт рантайм-пенальти.

**Визуализация (Mermaid)**

```mermaid
flowchart TD
    Source["Vue Source Code<br/>(contains if (__DEV__) { warn() })"] --> Bundler["Vite / Rollup Build Pipeline"]

    subgraph Bundler [Build Pipeline]
        Direction[DefinePlugin / Replace]
        Direction -->|npm run dev| DevPath["__DEV__ = true"]
        Direction -->|npm run build| ProdPath["__DEV__ = false"]

        DevPath --> DevCode["if (true) { warn() }"]
        ProdPath --> ProdCode["if (false) { warn() }"]

        ProdCode --> Minifier["Minifier (Terser/esbuild)<br/>Dead Code Elimination"]
    end

    DevCode --> ResultDev["Development Bundle<br/>(Large, Helpful Warnings)"]
    Minifier --> ResultProd["Production Bundle<br/>(Small, Fast, No Warnings)"]
```

**Ссылки на исходный код**

- [`packages/global.d.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/global.d.ts) (или глобальные декларации в TypeScript: `declare var __DEV__: boolean`)
- [`packages/runtime-core/src/warning.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/warning.ts) (Система логирования)
- [`packages/runtime-core/src/componentProps.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentProps.ts) (Проверка типов пропсов в рантайме)
- `scripts/build.js` (Настройки Rollup, генерирующие `.global.js`, `.esm-browser.js`, `.prod.js` сборки)
- Канон темы: [[Reactivity in Depth]]

**Разбор реализации (Code Deep Dive)**

В исходном коде фреймворка вы повсеместно встретите использование глобальных констант:

```typescript
// packages/runtime-core/src/vnode.ts (упрощено)
export function createVNode(type, props, children, patchFlag) {
  // ... базовая логика создания VNode ...

  // Код отладки, который будет вырезан в Production
  if (__DEV__) {
    // Валидация пропсов
    if (isVNode(type)) {
      warn(`Invalid vnode type when creating vnode...`)
    }
    // Интеграция с Vue Devtools (отслеживание создания компонента)
    vnode.__v_isVNode = true
    Object.preventExtensions(vnode) // Защита от мутаций VNode пользователем
  }

  return vnode
}
```

Как это работает на уровне TypeScript? В проекте объявлены глобальные переменные, чтобы TS не ругался на неопределенную переменную `__DEV__`.

```typescript
// global.d.ts
declare var __DEV__: boolean
declare var __TEST__: boolean
declare var __BROWSER__: boolean
```

При сборке через Rollup (для публикации npm-пакета) или Vite (в пользовательском приложении) используется плагин замены:

```javascript
// Конфигурация Vite/Rollup (концептуально)
import replace from '@rollup/plugin-replace'

export default {
  plugins: [
    replace({
      __DEV__: process.env.NODE_ENV !== 'production',
      preventAssignment: true
    })
  ]
}
```

Когда код проходит через минификатор для Production:

```javascript
// Было:
if (__DEV__) { warn("Error"); }
// Стало после replace:
if (false) { warn("Error"); }
// Стало после Terser/esbuild:
// (пустота)
```

**Оптимизации и Edge Cases (Подводные камни)**

1.  **Гарантия Dead Code Elimination:** Чтобы минификатор гарантированно мог вырезать блок, условие должно быть абсолютно статичным на этапе сборки (`false`). Нельзя писать `if (process.env.NODE_ENV !== 'production')` прямо в критическом рантайме, так как доступ к `process.env` в Node.js / браузере (если полифилится) медленный, и минификатор не всегда может безопасно развернуть это выражение, если оно не было заменено плагином.
2.  **Vue ESM-Browser сборка:** Vue поставляет специальную сборку `vue.esm-browser.js` (используется через `<script type="module">` в браузере без бандлера). В ней `process.env` недоступен. Поэтому Vue прекомпилирует этот файл так, чтобы `__DEV__` вычислялось динамически в браузере (обычно всегда включено, а для прода используется `vue.esm-browser.prod.js`).
3.  **Заморозка объектов (Object.preventExtensions/freeze):** В Dev-режиме Vue часто замораживает внутренние объекты (например, `VNode` или `props`), чтобы выбросить ошибку, если разработчик попытается их напрямую мутировать. В Prod-режиме эта заморозка отключена, так как `Object.freeze` имеет пенальти производительности и замедляет работу приложения.
