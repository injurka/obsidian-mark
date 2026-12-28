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

# Async Components Loader

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · apiAsyncComponent.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiAsyncComponent.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`defineAsyncComponent(loaderOrOptions)` возвращает `defineComponent`-обёртку** с `name: 'AsyncComponentWrapper'` и статическим `__asyncLoader` — по нему Suspense находит загрузчик.
- **Состояние — `ref`'ы внутри `setup()`:** `loaded`, `error`, `delayed` (ещё не истёк `delay`) плюс `pendingRequest` в замыкании; `setup` возвращает render-функцию, а не объект состояния.
- **`load()` идемпотентен:** при наличии `pendingRequest` возвращается он же; `loader().then().catch()` резолвит модуль, берёт `comp.default` при interop с ESM и вызывает `onLoad`/`onError`; `retry` перезапускает `load()`.
- **`delay` (200 мс по умолчанию)** — `delayed` стартует как `true` и сбрасывается по `setTimeout`; пока он `true`, render возвращает `null`, после — `loadingComponent`. `timeout` отклоняет `load()` через N мс отдельным таймером.
- **Внутри `<Suspense>`** `setup` возвращает промис, и показом fallback управляет Suspense, а не локальные `delayed`/`loadingComponent`.

## Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> Pending: render() вызван

    Pending --> LoadingComponent: Если delay прошел
    Pending --> Resolved: Promise resolved
    Pending --> ErrorComponent: Promise rejected / Timeout

    LoadingComponent --> Resolved: Promise resolved
    LoadingComponent --> ErrorComponent: Promise rejected

    Resolved --> [*]: Рендер реального компонента
    ErrorComponent --> [*]: Показ сообщения об ошибке
```

## Ссылки на исходный код (Source Code References)
- **Определение API:** [`packages/runtime-core/src/apiAsyncComponent.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiAsyncComponent.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

`defineAsyncComponent` возвращает "пустышку" — стейтфул компонент, который использует `setup()` для управления жизненным циклом загрузки.

```typescript
// packages/runtime-core/src/apiAsyncComponent.ts

export function defineAsyncComponent<
  T extends Component = { new (): ComponentPublicInstance }
>(source: AsyncComponentLoader<T> | AsyncComponentOptions<T>): T {
  // Нормализация опций (может быть передан просто промис-фабрика)
  const options = isFunction(source) ? { loader: source } : source
  const { loader, loadingComponent, errorComponent, delay = 200, timeout } = options

  // Кэш промиса, чтобы не вызывать loader дважды
  let pendingRequest: Promise<Component> | null = null
  let resolvedComp: Component | undefined

  return defineComponent({
    name: 'AsyncComponentWrapper',
    setup() {
      const instance = currentInstance!

      // Локальный стейт обертки
      const loaded = ref(false)
      const error = ref<Error>()
      const delayed = ref(!!delay)

      // Запуск загрузки
      if (!pendingRequest) {
        pendingRequest = loader()
          .then(comp => {
            // Поддержка ES Modules: import('./Comp.vue') возвращает { default: Comp }
            resolvedComp = comp.default || comp
            loaded.value = true
          })
          .catch(err => {
            error.value = err
          })
      }

      // Обработка delay для лоадера
      if (delay) {
        setTimeout(() => { delayed.value = false }, delay)
      }

      // Возвращаем render функцию
      return () => {
        if (loaded.value && resolvedComp) {
          // Успех: рендерим настоящий компонент, прокидывая все пропсы и слоты
          return createInnerComp(resolvedComp, instance)
        } else if (error.value && errorComponent) {
          // Ошибка
          return createVNode(errorComponent, { error: error.value })
        } else if (loadingComponent && !delayed.value) {
          // Лоадер (после задержки)
          return createVNode(loadingComponent)
        }
        // Ничего (ожидание delay)
        return null
      }
    }
  }) as any
}

function createInnerComp(comp: Component, parent: ComponentInternalInstance) {
  // Клонируем пропсы, слоты и передаем реальному компоненту
  const vnode = createVNode(comp, parent.vnode.props)
  vnode.children = parent.vnode.children
  return vnode
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Защита от моргания (Flicker Prevention):** Параметр `delay` (по умолчанию 200ms) решает классическую проблему UI. Если сеть быстрая, показ спиннера на 50ms вызовет неприятное "моргание" интерфейса. Загрузчик рендерит `null`, пока не пройдет `delay`.
- **Interop с ES Modules:** Функция `loader` (обычно `() => import('./Foo.vue')`) резолвится в модуль. Vue проверяет наличие `comp.default`, так как бандлеры кладут экспорт по умолчанию в это свойство.
- **Интеграция с Suspense:** Асинхронные компоненты в Vue 3 нативно интегрированы с `<Suspense>`. Если `defineAsyncComponent` используется внутри Suspense, HOC отдает управление промисом родителю (Suspense), который сам занимается отрисовкой fallback-контента. В коде это достигается за счет возврата Promise из `setup()`.
