---
type: internal
tags:
  - vue/internals
  - vue/internals/typescript
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[TypeScript with Vue]]"
---

# Type System Architecture

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[TypeScript with Vue]].
> Версия исходников · [Vue 3.5.47 · apiDefineComponent.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiDefineComponent.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)

- **Две роли системы типов:** внутренняя (строгая типизация reactivity, VDOM, compiler) и публичная (inference для Options API, Composition API, `<script setup>` без аннотаций).
- **Инвариант кодовой базы:** публичный интерфейс — строгий, реализация — на `any`/`as any`. Причина: точное моделирование рекурсивных пользовательских типов даёт «Type instantiation is excessively deep» и деградацию скорости tsc.
- **Branded types на границе:** в интерфейсе для пользователя `[RefSymbol]: true`, в рантайме достаточно `__v_isRef = true` — структура объекта не даёт спутать `{ value }` с `Ref`.
- **Пакеты:** внутренние типы живут рядом с кодом (`runtime-core`, `reactivity`), публичные реэкспортируются из `vue`; расширения вроде `ComponentCustomProperties`/`GlobalComponents` — точки входа для плагинов.

## 2. Визуализация (Mermaid)

```mermaid
graph TD
    subgraph UserSpace["User Space (DX)"]
        A[SFC / Vue Components] --> B(Public APIs: defineComponent, ref, reactive)
    end

    subgraph TypeDefinitions [Type Definitions]
        B --> C{Public Types}
        C --> D[ExtractPropTypes]
        C --> E[UnwrapRef]
        C --> F[ComponentPublicInstance]
    end

    subgraph InternalSpace["Internal Implementation (Vue Core)"]
        D -.-> |Type Erased / as any| G(Runtime Core)
        E -.-> |Type Erased / as any| H(Reactivity System)
        F -.-> |Internal Proxy| I(Component Instance)
    end

    style UserSpace fill:#2c3e50,stroke:#42b983,stroke-width:2px,color:#fff
    style InternalSpace fill:#1a1a1a,stroke:#d35400,stroke-width:2px,color:#fff
```

## 3. Ссылки на исходный код (Source Code References)

- [`packages/runtime-core/src/apiDefineComponent.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiDefineComponent.ts) — Публичные API для определения компонентов.
- [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts) — Сложные типы развертывания (`UnwrapRef`).
- [`packages/runtime-core/src/componentPublicInstance.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentPublicInstance.ts) — Типы для `this` в компонентах.

## 4. Разбор реализации (Code Deep Dive)

Внутри Vue часто применяется паттерн "публичный интерфейс (сложный TS) + внутренняя реализация (упрощенный TS / `any`)".

```typescript
// Пример из пакета reactivity. Публичный тип Ref сложен:
export interface Ref<T = any> {
  value: T
  /**
   * Маркер типа, не существует в рантайме.
   * Нужен для того, чтобы TS отличал Ref от обычного объекта.
   */
  [RefSymbol]: true
}

// Внутренняя реализация класса Ref:
class RefImpl<T> {
  private _value: T
  private _rawValue: T

  public dep?: Dep = undefined
  public readonly __v_isRef = true // Рантайм-флаг, а не TS-символ

  constructor(value: T, public readonly __v_isShallow: boolean) {
    this._rawValue = __v_isShallow ? value : toRaw(value)
    // Внутри используется toReactive, который возвращает тот же тип, но под капотом Proxy
    this._value = __v_isShallow ? value : toReactive(value)
  }

  get value() {
    trackRefValue(this)
    return this._value
  }

  set value(newVal) {
    // ... логика обновления и triggerRefValue
  }
}
```

Разница между `[RefSymbol]: true` (в интерфейсе для юзеров) и `__v_isRef = true` (в рантайме) — это классический паттерн "branded types" (брендирование типов). Он защищает пользователей от случайного приравнивания обычного объекта с полем `value` к `Ref`, в то время как рантайму достаточно проверки булевого флага.

## 5. Оптимизации и Edge Cases (Подводные камни)

1. **Avoid Deep Instantiations:** Рекурсивные типы, такие как `UnwrapRef` (который "снимает" Ref с каждого поля вложенного объекта), могут вызывать падение TS Server в больших проектах. Чтобы этого избежать, во Vue добавлены механизмы `BailTypes` — типы (например, VNode или Window), на которых рекурсия жестко останавливается.
2. **`any` for Internal Speed:** Использование `as any` во внутренних механизмах — это не признак плохого кода, а осознанная оптимизация времени компиляции (build time) самого ядра. TS-компилятору не нужно проверять сложные выводы (inferences) на каждый чих внутри функции рендеринга.
3. **Prettify (Flattening):** Часто типы оборачиваются в специальные утилиты вроде `type Prettify<T> = { [K in keyof T]: T[K] } & {}`, чтобы при наведении курсора в IDE разработчик видел плоский понятный объект, а не монструозное пересечение `Intersection<A, B> & ExtractPropTypes<C>`.

## Связанное

- [[TypeScript with Vue]]
