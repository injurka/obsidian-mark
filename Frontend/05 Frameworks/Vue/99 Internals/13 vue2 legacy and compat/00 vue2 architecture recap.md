---
type: internal
tags:
  - vue/internals
  - vue/internals/legacy
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue 2 to Vue 3 Migration]]"
---

# Vue 2 Architecture Recap & Legacy

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue 2 to Vue 3 Migration]].
> Версия исходников · [Vue 3.5.47 · apiCreateApp.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Vue 2 — монолитный конструктор `Vue`: регистрация мутирует сам объект (`Vue.mixin` → `this.options = mergeOptions(this.options, mixin)`), а `new Vue()` мержит глобальные опции в каждый инстанс.
- Изоляции нет: `Vue.use()`/`Vue.mixin()` глобальны, два приложения делят один `window.Vue` (проблема микрофронтендов и разных версий плагинов).
- Tree-shaking невозможен: `Vue.nextTick`, `Vue.observable` — свойства объекта, бандлер их не вырежет.
- Vue 3: `createApp` создаёт изолированный `createAppContext()`, `vnode.appContext = context` пробрасывает его в дерево, `mixin` пишет только в `context.mixins`.
- `mergeOptions` — самая дорогая операция инстанцирования во Vue 2; с `setup()` этот этап фактически исчезает.
- Монолит разделён на пакеты (`reactivity`, `runtime-core`, `compiler-core`), глобальные API стали именованными экспортами.

## 2. Визуализация (Mermaid)
Сравнение архитектуры глобального состояния Vue 2 и изолированных контекстов Vue 3.

```mermaid
graph TD
    subgraph Vue 2: Global Mutation
        V2[Global Vue Constructor]
        V2 -- "Vue.use(Router)" --> P1[Router attached globally]
        V2 -- "Vue.mixin()" --> M1[Global Mixin]
        V2 -- "new Vue()" --> AppA[App A]
        V2 -- "new Vue()" --> AppB[App B - Polluted]
        AppA -. "Shares global state" .- AppB
    end

    subgraph Vue 3: App Context
        C[createApp]
        C --> App1[App 1 Instance]
        C --> App2[App 2 Instance]
        App1 -- "app.use(Router)" --> P2[Router attached to App 1]
        App2 -- "Isolated" --> Iso[No pollution]
    end
```

## 3. Ссылки на исходный код (Source Code References)
- **Vue 2 (Global API):** `src/core/global-api/index.ts`
- **Vue 2 (Instance Init):** `src/core/instance/init.ts`
- **Vue 3 (App Context):** [`packages/runtime-core/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts)
- Канон: [[Vue 2 to Vue 3 Migration]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)

Во Vue 2 плагины и миксины мутировали сам класс `Vue`, добавляя свойства в `Vue.options`, которые затем мержились в каждый создаваемый компонент.

```typescript
// Vue 2 - src/core/global-api/mixin.ts (упрощенно)
export function initMixin(Vue: GlobalAPI) {
  Vue.mixin = function (mixin: Object) {
    // Мутация глобального объекта опций
    this.options = mergeOptions(this.options, mixin)
    return this
  }
}
```

Во Vue 3 используется концепция `AppContext`. При вызове `createApp` создается изолированный объект приложения со своим собственным `context`, который передается корню и всем дочерним компонентам.

```typescript
// Vue 3 - packages/runtime-core/src/apiCreateApp.ts (упрощенно)
export function createAppAPI(render: RootRenderFunction) {
  return function createApp(rootComponent, rootProps = null) {
    const context = createAppContext() // Изолированный контекст!
    const app: App = {
      _context: context,
      use(plugin: Plugin, ...options: any[]) {
        plugin.install(app, ...options)
        return app
      },
      mixin(mixin: ComponentOptions) {
        // Мутация только контекста КОНКРЕТНОГО приложения
        context.mixins.push(mixin)
        return app
      },
      mount(rootContainer) {
        const vnode = createVNode(rootComponent, rootProps)
        vnode.appContext = context // Проброс контекста в дерево
        render(vnode, rootContainer)
      }
    }
    return app
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Утечки памяти в микрофронтендах:** Мутация глобального `Vue` во Vue 2 делала крайне сложным использование Vue в микрофронтендах, где несколько микроприложений (возможно, требующих разные версии плагинов) делили один объект `window.Vue`. Vue 3 решает это полностью через `createApp`.
- **Global API Tree-Shaking:** Во Vue 2 методы вроде `Vue.nextTick`, `Vue.observable` нельзя было вырезать бандлером, так как они были свойствами объекта. Во Vue 3 это независимые экспорты `import { nextTick } from 'vue'`, что позволяет сборщикам (Rollup, Webpack) удалять неиспользуемый код.
- **Внутренний мердж опций (Option Merging):** Во Vue 2 `mergeOptions` был одной из самых ресурсоемких операций при инстанцировании компонента из-за необходимости слияния глобальных, локальных опций и миксинов. Во Vue 3 с `setup()` и Composition API этот этап фактически пропускается, так как логика инкапсулируется в функции, а не объектах конфигурации.
