---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Public Instance Proxy

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · componentPublicInstance.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentPublicInstance.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`PublicInstanceProxyHandlers` — один `Proxy` над `instance.ctx`** (`{ _: instance }`), а не над инстансом; реализованы `get`, `set`, `has`, `deleteProperty`, `ownKeys`.
- **`accessCache = Object.create(null)`** (создаётся в `setupStatefulComponent`) хранит, *где* нашёлся ключ: `SETUP`, `DATA`, `CONTEXT`, `PROPS`, `OTHER`. Первый резолв платит за `hasOwnProperty`, последующие идут по числовому коду за O(1).
- **Порядок резолва в `get`:** `setupState` → `data` → `propsOptions[0]` → `ctx` → `publicPropertiesMap` (для `$`-ключей) → `appContext.config.globalProperties`; `$attrs` отдельно вызывает `track(instance, TrackOpTypes.GET, key)`.
- **`set` запрещает мутацию props:** ключ из `propsOptions[0]` даёт dev-warning и `return false`; остальное маршрутизируется в `setupState` → `data` → `ctx`.
- **Инвариант: `.value` раскрывается не здесь, а в `setupState`** — `instance.setupState = proxyRefs(setupResult)`, поэтому прокси просто читает готовое значение.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A["Доступ к this.msg <br/> или шаблон: {{ msg }}"] --> B{"Proxy Handler (get)"}
    B --> C{"Ключ начинается с '$'?"}

    C -- Нет --> D{"Есть в accessCache?"}
    D -- Да --> E["Вернуть закэшированное <br/> (setup, data, props, ctx)"]
    D -- Нет --> F["Поиск по приоритетам: <br/> 1. setupState <br/> 2. data <br/> 3. props <br/> 4. ctx"]
    F --> G["Записать в accessCache <br/> и вернуть значение"]

    C -- Да --> H{"Это Public API? <br/> ($el, $parent, etc.)"}
    H -- Да --> I["Вернуть из publicPropertiesMap"]
    H -- Нет --> J{"В globalProperties?"}
    J -- Да --> K["Вернуть глобальное свойство"]
```


## Ссылки на исходный код (Source Code References)
- **Обработчики Proxy:** [`packages/runtime-core/src/componentPublicInstance.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentPublicInstance.ts) (объект `PublicInstanceProxyHandlers`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Ядро Proxy-хендлера использует концепцию "Bit Fields" (`accessCache`) для мега-быстрого резолва ключей, чтобы не делать `hasOwnProperty` на каждом рендере.

```typescript
// packages/runtime-core/src/componentPublicInstance.ts

export const PublicInstanceProxyHandlers: ProxyHandler<any> = {
  get({ _: instance }: ComponentRenderContext, key: string) {
    const { ctx, setupState, data, props, accessCache, type, appContext } = instance

    // 1. Быстрый путь (Fast Path): если ключ не начинается с '$' (встроенные свойства)
    if (key[0] !== '$') {
      // Кэш доступа: запоминаем, ГДЕ мы нашли этот ключ в прошлый раз
      const n = accessCache![key]
      if (n !== undefined) {
        switch (n) {
          case AccessTypes.SETUP: return setupState[key]
          case AccessTypes.DATA: return data[key]
          case AccessTypes.CONTEXT: return ctx[key]
          case AccessTypes.PROPS: return props![key]
        }
      } else if (setupState !== EMPTY_OBJ && hasOwn(setupState, key)) {
        // Если найдено в setupState
        accessCache![key] = AccessTypes.SETUP
        return setupState[key]
      } else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
        // Если найдено в data()
        accessCache![key] = AccessTypes.DATA
        return data[key]
      } else if (
        // Пропсы
        (normalizedProps = instance.propsOptions[0]) &&
        hasOwn(normalizedProps, key)
      ) {
        accessCache![key] = AccessTypes.PROPS
        return props![key]
      } else if (ctx !== EMPTY_OBJ && hasOwn(ctx, key)) {
        accessCache![key] = AccessTypes.CONTEXT
        return ctx[key]
      } else if (!__VUE_OPTIONS_API__ || !hasSetupBinding(state, key)) {
         // fallback ...
      }
    }

    // 2. Обработка встроенных свойств (начинаются с $)
    const publicGetter = publicPropertiesMap[key]
    if (publicGetter) {
      if (key === '$attrs') { track(instance, TrackOpTypes.GET, key) }
      return publicGetter(instance) // Например: $el -> instance.vnode.el
    } else if (
      // 3. Глобальные свойства
      hasOwn(appContext.config.globalProperties, key)
    ) {
      return appContext.config.globalProperties[key]
    }
    // ...
  },

  set({ _: instance }: ComponentRenderContext, key: string, value: any): boolean {
    const { data, setupState, ctx } = instance

    // Запрет мутации props
    if (instance.propsOptions[0] && hasOwn(instance.propsOptions[0], key)) {
      __DEV__ && warn(`Attempting to mutate prop "${key}". Props are readonly.`)
      return false
    }

    // Маршрутизация сеттера по приоритету (setupState -> data)
    if (setupState !== EMPTY_OBJ && hasOwn(setupState, key)) {
      setupState[key] = value
      return true
    } else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
      data[key] = value
      return true
    }
    // ...
    return true
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **AccessCache (Кэш Доступа):** Proxy `get` вызывается тысячи раз во время рендеринга шаблона. Использование `hasOwn` (Object.prototype.hasOwnProperty.call) очень дорогое. Поэтому Vue использует объект `accessCache` внутри компонента. При первом обращении к `msg`, Vue ищет его, находит, например, в `setupState`, и записывает `accessCache['msg'] = AccessTypes.SETUP` (числовой Enum). При следующем рендере `get` сразу забирает значение по индексу, достигая сложности O(1).
- **Защита Props:** В Proxy `set` вшита строгая проверка: если ключ является пропсом, Vue выбрасывает warning и блокирует мутацию. Однонаправленный поток данных (One-way data flow) энфорсится именно здесь.
- **with() Statement (Compiler DOM):** Если вы используете In-Browser компиляцию (шаблон из HTML), сгенерированная рендер-функция оборачивается в блок `with (this) { return h('div', msg) }`. Это старая JS-фича, которая перехватывает все обращения к переменным в шаблоне и направляет их в PublicInstance Proxy.
