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

# Provide / Inject Chain

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · apiInject.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiInject.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`instance.provides` — объект, чей прототип указывает на `provides` родителя**, поэтому `inject` — это `key in provides`: поиск по prototype chain силами движка, без обхода дерева инстансов.
- **Ленивое копирование:** `provide()` сравнивает `parentProvides === provides` и только при совпадении делает `currentInstance.provides = Object.create(parentProvides)`. Компонент без `provide` не платит памятью и не мутирует родителя.
- **Корень берёт `vnode.appContext.provides`** (когда `instance.parent == null`), а `currentApp` (например, внутри `app.runWithContext`) перекрывает инстанс — туда же пишет `app.provide`.
- **`inject` принимает `InjectionKey<T>` (Symbol) и строки**; `defaultValue` при `treatDefaultAsFactory` вызывается как фабрика с `this = instance.proxy`.
- **Сам DI-контейнер не реактивен:** реактивность приходит только из значения (`ref`/`reactive`), поэтому `provide('x', 1)` не обновится никогда.

## Визуализация (Mermaid)

```mermaid
flowchart BT
    subgraph Component C
        C_provides["provides: Object.create(B.provides)"]
        inject_foo["inject('foo')"] --> C_provides
    end

    subgraph Component B
        B_provides["provides: Object.create(A.provides)"]
        B_provides -- "provide('bar', 2)" --> B_provides_mod["{ bar: 2 }"]
    end

    subgraph Component A
        A_provides["provides: Object.create(App.provides)"]
        A_provides -- "provide('foo', 1)" --> A_provides_mod["{ foo: 1 }"]
    end

    subgraph App Context
        App_provides["app.provides: Object.create(null)"]
    end

    C_provides --> B_provides_mod
    B_provides_mod --> A_provides_mod
    A_provides_mod --> App_provides

    %% Поиск foo из компонента C
    inject_foo -.->|Не найдено в C| B_provides_mod
    B_provides_mod -.->|Не найдено в B| A_provides_mod
    A_provides_mod -.->|Найдено!| A_provides_mod
```

## Ссылки на исходный код (Source Code References)
- **Provide/Inject API:** [`packages/runtime-core/src/apiInject.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiInject.ts)
- **Инициализация в компоненте:** [`packages/runtime-core/src/component.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/component.ts) (функция `createComponentInstance`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Магия Provide/Inject заключается в том, как инициализируется объект `provides` при создании компонента.

```typescript
// packages/runtime-core/src/apiInject.ts

export function provide<T>(key: InjectionKey<T> | string | number, value: T) {
  if (!currentInstance) {
    if (__DEV__) warn(`provide() can only be used inside setup().`)
    return
  }

  let provides = currentInstance.provides
  // По умолчанию инстанс компонента наследует provides родителя.
  // Но если компонент хочет сделать свой provide, он должен создать свой собственный
  // объект provides, где прототипом будет объект provides родителя.
  const parentProvides =
    currentInstance.parent && currentInstance.parent.provides

  // Проверка: мы мутируем ли мы уже собственный объект или всё ещё ссылаемся на родительский?
  if (parentProvides === provides) {
    // Создаем новый объект с прототипом родителя! (Ключевая логика)
    provides = currentInstance.provides = Object.create(parentProvides)
  }

  // Сохраняем значение
  provides[key as string] = value
}

export function inject(
  key: InjectionKey<any> | string,
  defaultValue?: unknown,
  treatDefaultAsFactory = false
) {
  // Получаем текущий активный инстанс
  const instance = currentInstance || currentRenderingInstance
  if (instance) {
    // Если компонент в корне, берем appContext.provides, иначе родительский
    const provides =
      instance.parent == null
        ? instance.vnode.appContext && instance.vnode.appContext.provides
        : instance.parent.provides

    if (provides && (key as string | symbol) in provides) {
      // Ключевой момент: in оператор ищет по всей цепочке прототипов!
      return provides[key as string]
    } else if (arguments.length > 1) {
      // Возврат fallback / defaultValue
      return treatDefaultAsFactory && isFunction(defaultValue)
        ? defaultValue.call(instance.proxy)
        : defaultValue
    } else if (__DEV__) {
      warn(`injection "${String(key)}" not found.`)
    }
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **O(1) Memory & Prototype Delegation:** Использование `Object.create(parentProvides)` — гениальное решение. Если компонент ничего не "провайдит", он просто хранит ссылку на `provides` родителя (нулевые затраты по памяти). Поиск при `inject` делегируется самому быстрому механизму JS движков — Prototype Chain Resolving.
- **Предотвращение мутаций родителя:** Проверка `parentProvides === provides` необходима. При инициализации `instance.provides = parent.provides`. Если бы мы сразу записали `instance.provides[key] = value`, мы бы мутировали объект родителя, и эти данные утекли бы "вверх" и к "сиблингам". Создание `Object.create` происходит *лениво* — только в момент первого вызова `provide()` внутри этого компонента.
- **Реактивность:** Сам DI контейнер не реактивен. Но если `value` является `ref` или `reactive`, то получатель сможет отслеживать изменения. Именно так работают Vue Router (провайдит реактивный текущий route) и Pinia.
