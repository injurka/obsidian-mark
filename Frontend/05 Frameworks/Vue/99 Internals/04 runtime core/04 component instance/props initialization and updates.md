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

# Props Initialization & Updates

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · componentProps.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentProps.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **`initProps` делит `vnode.props` на два объекта:** объявленные ключи → `props`, всё остальное (кроме reserved) → `attrs`. Сам `instance.propsOptions = [options, needCastKeys]` приходит из `normalizePropsOptions(type, appContext)` при создании инстанса и кэшируется в `appContext.propsCache`.
- **`instance.props = shallowReactive(props)`** у stateful-компонентов. Глубокая реактивность не нужна: если родитель передал `state.user`, это уже Proxy, и мутация `props.user.name` триггерит исходный объект родителя, а не пропс.
- **`updateProps` мутирует существующий объект `instance.props`**, а не заменяет его: триггер приходит от shallowReactive-сеттера, поэтому render effect ребёнка узнаёт об изменении без сравнения ссылок.
- **Разделение устойчиво на весь жизненный цикл:** ключ, объявленный в `props`, никогда не попадёт в `attrs` — даже когда значение пропса стало `undefined`; `$attrs` собирается только из оставшихся ключей (`setFullProps`).
- **Boolean casting выполняется на `initProps` по `needCastKeys`:** `''` и имя-с-дефисом → `true`, отсутствующее значение при `type: Boolean` без default → `false`.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Родительский VNode <br/> <Child id="box" count="1" />] --> B["vnode.props: {id: 'box', count: 1}"]
    B --> C["initProps(instance, vnode.props)"]

    C --> D{Анализ Child.propsOptions}
    D --> E["extract: 'count' -> instance.props"]
    D --> F["extract: 'id' -> instance.attrs"]

    E --> G["shallowReactive(props)"]
    F --> H["shallowReactive(attrs) если нужно"]

    subgraph Update Phase
        I["Родитель рендерится заново"] --> J["updateComponent(Child)"]
        J --> K["updateProps(instance.props, nextVNode.props)"]
        K --> L["Мутация existing props"]
        L -->|"Trigger ReactiveEffect"| M["Child Patch"]
    end
```

## Ссылки на исходный код (Source Code References)
- **Инициализация и обновление:** [`packages/runtime-core/src/componentProps.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentProps.ts) (функции `initProps`, `updateProps`, `setFullProps`)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

В момент создания компонента вызывается `initProps`:

```typescript
// packages/runtime-core/src/componentProps.ts

export function initProps(
  instance: ComponentInternalInstance,
  rawProps: Data | null,
  isStateful: number,
  isSSR = false
) {
  const props: Data = {}
  const attrs: Data = {}

  // Компонент компилирует свои опции `props` (определяя типы, дефолты) в нормализованный вид
  // Этот процесс кэшируется глобально для каждого типа компонента!
  const [options, needCastKeys] = instance.propsOptions

  let hasExtractedProps = false
  if (rawProps) {
    for (const key in rawProps) {
      const value = rawProps[key]

      // Разделяем на props и attrs
      if (options && hasOwn(options, key)) {
        props[key] = value
        hasExtractedProps = true
      } else if (!isReservedProp(key)) {
        attrs[key] = value
      }
    }
  }

  // Применение дефолтных значений и кастинг типов (Boolean)
  if (options) {
    for (const key in options) {
      // Если ключа нет в переданных, но есть дефолт, ставим дефолт
      // Если тип Boolean, кастуем (' ' -> true, null -> false)
      let opt = options[key]
      if (opt != null) { ... }
    }
  }

  // Ключевой момент: Пропсы делаются shallowReactive.
  // Мы делаем поверхностную реактивность, так как глубокая реактивность (deep)
  // уже обеспечена родителем. Нет смысла оборачивать объект дважды.
  if (isStateful) {
    instance.props = __DEV__ ? shallowReadonly(props) : props
    // Обратите внимание: в production props не оборачиваются в readonly!
    // Это экономит память. Мутации пропсов отслеживаются на уровне Proxy сеттеров.
  } else {
    // Функциональные компоненты
    instance.props = attrs
  }

  instance.attrs = attrs
}

export function updateProps(
  instance: ComponentInternalInstance,
  nextVNode: VNode,
  optimized: boolean
) {
  const { props: rawProps } = nextVNode
  const { props, attrs } = instance

  // Мы мутируем СУЩЕСТВУЮЩИЙ объект props (instance.props)
  // Поскольку он обернут в shallowReactive, изменение любого ключа
  // затриггерит renderEffect компонента.

  for (const key in rawProps) {
    // ... присвоение props[key] = rawProps[key]
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Shallow Reactive:** `instance.props` оборачивается только в `shallowReactive`. Это сделано для максимальной производительности. Если родитель передал реактивный объект `state.user`, он уже является Proxy. Vue просто записывает эту ссылку в `instance.props.user`. Мутация `props.user.name` не триггерит пропс, она триггерит исходный `state` родителя.
- **PropsOptions Cache:** Функция нормализации опций пропсов (парсинг `defineProps`) выполняется ровно ОДИН раз для типа компонента. Результат сохраняется в `instance.appContext.propsCache` (через `WeakMap`). При создании 1000 одинаковых компонентов, тяжелый парсинг конфигурации пропсов опускается 999 раз.
- **Production Readonly:** В режиме Production Vue **не** делает объект `instance.props` иммутабельным через `shallowReadonly`. Разработчик всё равно не должен мутировать пропсы напрямую, и если он это сделает, багов не избежать. Но убирая обертку в production, ядро экономит целую фабрику Proxy и время выполнения для каждого компонента.
