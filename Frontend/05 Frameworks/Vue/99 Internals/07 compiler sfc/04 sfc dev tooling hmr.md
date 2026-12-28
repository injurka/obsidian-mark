---
type: internal
tags:
  - vue/internals
  - vue/internals/sfc
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[SFC]]"
---

# SFC Dev Tooling & HMR (Hot Module Replacement)

> Версия исходников · [Vue 3.5.47 · compileTemplate.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileTemplate.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **ID компонента:** `hash(filename)`; он же `__hmrId`, по нему рантайм находит инстансы.
- **Код в модуле:** `__exports__.__hmrId` и `import.meta.hot.accept` с разветвлением: есть новый `render` → `__VUE_HMR_RUNTIME__.rerender(id, render)`, иначе → `reload(id, component)`.
- **Рантайм:** `hmr.ts` держит `Map<id, Set<ComponentInternalInstance>>`; `rerender` инвалидирует update-эффекты всех инстансов, `reload` пересоздаёт компонент с переносом состояния.
- **Гранулярность:** сравнение хешей блоков в `SFCDescriptor` — правка `<template>`/`<style>` не трогает `<script>`, состояние сохраняется.
- **Что всегда идёт через `reload`:** изменение `<script setup>` и функциональные компоненты (у них нет инстанса для `rerender`).

## 2. Визуализация (Mermaid)
```mermaid
sequenceDiagram
    participant Ed as Editor
    participant Vi as Vite SFC
    participant Br as HMR runtime
    participant App as Vue app
    Ed->>Vi: сохранили .vue
    Vi->>Vi: parse и дифф блоков
    alt изменился template
        Vi->>Br: новая render-функция
        Br->>App: rerender(id)
        App->>App: патч VDOM, стейт жив
    else изменился script
        Vi->>Br: новый компонент
        Br->>App: reload(id)
        App->>App: unmount и mount, стейт сброшен
    else изменился style
        Vi->>Br: новый CSS
        Br->>Br: замена тега style в head
    end
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/compileTemplate.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileTemplate.ts) — инъекция HMR ID.
- [`packages/compiler-sfc/src/parse.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts) — вычисление `shouldForceReload`.
- [`packages/runtime-core/src/hmr.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/hmr.ts) — HMR Runtime (клиентская часть).

## 4. Разбор реализации (Code Deep Dive)
Каждому компоненту присваивается хеш на основе пути к файлу: `const id = hash(filename)`.
Компилятор оборачивает экспорт компонента в HMR-логику:

```javascript
// Сгенерированный код (упрощенно)
import { render } from "./MyComp.vue?vue&type=template"
import script from "./MyComp.vue?vue&type=script"

const __exports__ = script
__exports__.render = render
__exports__.__hmrId = "123456" // ID для HMR

// HMR API (Vite/Webpack)
if (import.meta.hot) {
  __exports__.__hmrId = "123456"
  import.meta.hot.accept(mod => {
    if (!mod) return
    const { default: updated, render: updatedRender } = mod
    // Если изменился только шаблон
    if (updatedRender) {
      __VUE_HMR_RUNTIME__.rerender(updated.__hmrId, updatedRender)
    } else {
      // Если изменился скрипт
      __VUE_HMR_RUNTIME__.reload(updated.__hmrId, updated)
    }
  })
}
```
Клиентский рантайм `hmr.ts` держит глобальный Map активных инстансов: `map.set(id, Set<ComponentInternalInstance>)`. При вызове `rerender` он пробегается по Set'у и инвалидирует их `update` эффекты.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Точечная инвалидация (Granular HMR)**: Компилятор SFC сравнивает хеши блоков старого и нового `SFCDescriptor`. Это позволяет избежать потери стейта при редактировании шаблона или стилей. Стейт сбрасывается только при изменении логики в `<script>`.
- **HMR в Functional Components**: Функциональные компоненты не имеют инстанса, поэтому для них работает только `reload` (полная перезагрузка дерева начиная с родителя).
- **Setup Block HMR**: Редактирование `<script setup>` требует `reload`, так как меняются замыкания и структура реактивных графов, обновить которые на лету без утечек памяти и багов невозможно.

## Связанное

- [[SFC]] — канон темы
