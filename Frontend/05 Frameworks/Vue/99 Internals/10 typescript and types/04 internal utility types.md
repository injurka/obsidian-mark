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

# Internal Utility Types

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[TypeScript with Vue]].
> Версия исходников · [Vue 3.5.47 · ref.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)

- **`IfAny<T, Y, N>`** — детект `any` через дистрибутивный трюк (`0 extends 1 & T`); нужен, чтобы не разворачивать `any` как объект.
- **`UnwrapRef<T>`** — рекурсивное разворачивание `ref` внутри `reactive` и массивов; от «excessively deep instantiation» защищено `BailTypes`.
- **`Prettify<T>`** (`Expand`/`Compute`) сворачивает пересечения `{a} & {b}` в плоский `{a, b}` — иначе hover в IDE нечитаем.
- **Инвариант:** типы моделируют рантайм (`.value` не нужен) ровно до той границы, где начинается деградация производительности tsc.

## 2. Визуализация (Mermaid)

```mermaid
graph TD
    A["Input Type: { a: Ref<number>, b: { c: Ref<string> } }"] --> B("UnwrapNestedRefs<T>")

    B --> C{"Is Base Type?"}
    C -- "Yes (string, number, BailTypes)" --> D["Return T"]
    C -- "No" --> E{"Is Array?"}

    E -- "Yes" --> F["UnwrapArray<T>"]
    E -- "No" --> G{"Is Object?"}

    G -- "Yes" --> H["Map [K in keyof T]: UnwrapRef<T[K]>"]
    H --> I["Output Type: { a: number, b: { c: string } }"]
```

## 3. Ссылки на исходный код (Source Code References)

- [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts) — `UnwrapRef`, `ShallowUnwrapRef`, `BailTypes`.
- [`packages/shared/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/index.ts) — `Prettify`, `IfAny`, `IsUnion`.
- [`packages/runtime-core/src/componentProps.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentProps.ts) — `ExtractPropTypes`.

## 4. Разбор реализации (Code Deep Dive)

Давайте заглянем в "моторный отсек" системы реактивности:

### `IfAny<T, Y, N>`
Часто нужно определить, передал ли пользователь тип `any`. `any` обходит стандартные проверки TS. Хак для обнаружения `any` строится на том, что `0 extends 1` ложно, но если подставить `any`, выражение вычисляется иначе.
```typescript
// Возвращает Y если T это any, иначе N
export type IfAny<T, Y, N> = 0 extends 1 & T ? Y : N
```

### `UnwrapRef<T>`
Это сердце системы типов реактивности. Обратите внимание на рекурсивность и защиту от падений компилятора (`BailTypes`).
```typescript
export type UnwrapRef<T> = T extends ShallowRef<infer V>
  ? V
  : T extends Ref<infer V>
    ? UnwrapNestedRefs<V>
    : UnwrapNestedRefs<T>

export type UnwrapNestedRefs<T> = T extends Ref ? T : UnwrapRefSimple<T>

type UnwrapRefSimple<T> = T extends
  | Function
  | CollectionTypes // Map, Set, WeakMap
  | BaseTypes // string, number, boolean
  | VNode
  | Window
  | Node // BailTypes - здесь рекурсия останавливается!
  ? T
  : T extends ReadonlyArray<any>
    ? { [K in keyof T]: UnwrapRefSimple<T[K]> }
    : T extends object & { [ShallowReactiveMarker]?: never }
      ? { [K in keyof T]: UnwrapRefSimple<T[K]> }
      : T
```

### `Prettify<T>` (также известен как `Expand` или `Compute`)
Используется повсеместно, чтобы преобразовать `{ a: 1 } & { b: 2 }` в `{ a: 1, b: 2 }` для читабельности в IDE.
```typescript
export type Prettify<T> = { [K in keyof T]: T[K] } & {}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

1. **BailTypes (Предотвращение бесконечной рекурсии):** Если в реактивное состояние положить инстанс `Window`, `VNode` или сложный DOM-узел, рекурсивный обход `UnwrapRef` уйдет в бесконечный цикл (у DOM-узлов есть ссылки на `parentNode` и `childNodes`, создающие циклы графа). Хардкодинг "Bail Types" заставляет TS компилятор немедленно вернуть сам тип, пропуская его внутренности.
2. **`ShallowReactiveMarker`:** Для оптимизации рантайма (и типизации) существуют `shallowReactive` и `shallowRef`. В типах используется специальный скрытый символ/поле `[ShallowReactiveMarker]`. В `UnwrapRefSimple` есть проверка: если объект имеет этот маркер, рекурсивный разворот останавливается, отражая поведение рантайма (мелкая реактивность не трогает вложенные свойства).
3. **Деградация скорости компиляции (Compile Time):** Широкое использование `[K in keyof T]` и `infer` в массивах замедляет работу TS. Поэтому внутри кодовой базы ядра (в директориях `src`) эти утилиты кастятся через `as any`, а применяются только на границе экспорта для конечного пользователя.

## Связанное

- [[TypeScript with Vue]]
