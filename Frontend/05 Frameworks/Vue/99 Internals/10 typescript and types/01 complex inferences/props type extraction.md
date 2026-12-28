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

# Props Type Extraction

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[TypeScript with Vue]].
> Версия исходников · [Vue 3.5.47 · componentProps.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentProps.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)

- **`ExtractPropTypes<P>` — оркестратор:** разбирает рантайм-объявление (`String`/`Number`/`Boolean`, `required`, `default`) в TS-тип.
- **Конструктор маппится условными типами** на примитив (`StringConstructor` → `string`); `Boolean` обрабатывается отдельно из-за семантики присутствия/отсутствия атрибута.
- **Склейка через пересечение:** `required: true` уходит в обязательный блок, остальное — в блок с `?`; наличие `default` снимает `undefined` из типа.
- **Вспомогательные извлекатели:** `InferPropTypes` даёт тип значения по конструктору, `ExtractDefaultPropTypes` — тип из `default` для опциональных пропов.

## 2. Визуализация (Mermaid)

```mermaid
graph TD
    A["Runtime Prop: { type: String, required: true }"] --> B(ExtractPropTypes)

    B --> C{"Is required: true?"}
    C -- "Yes" --> D["Add to Required Keys"]
    C -- "No" --> E["Add to Optional Keys"]

    B --> F(InferPropType)
    F --> G{"Is PropType<T> used?"}
    G -- "Yes" --> H["Extract T"]
    G -- "No" --> I{"Constructor Match?"}

    I -- "String" --> J["string"]
    I -- "Number" --> K["number"]
    I -- "Array" --> L["any[]"]

    D & H & J --> M["Final TS Type: { propName: string }"]
    E & H & J --> N["Final TS Type: { propName?: string }"]
```

## 3. Ссылки на исходный код (Source Code References)

- [`packages/runtime-core/src/componentProps.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/componentProps.ts) — Место обитания `ExtractPropTypes` и `InferPropType`.
- [`packages/shared/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/index.ts) — Вспомогательные типы для анализа массивов и объектов.

## 4. Разбор реализации (Code Deep Dive)

В ядре Vue процесс извлечения типов разбит на несколько этапов. Главный оркестратор — `ExtractPropTypes`.

```typescript
// Упрощенная выдержка из componentProps.ts

// 1. Утилита PropType используется разработчиками для "проброса" сложных типов через рантайм-объект.
// В рантайме она ничего не делает, это просто маркер для TS.
export type PropType<T> = PropConstructor<T> | PropConstructor<T>[]

// 2. InferPropType переводит рантайм-конструктор в TS тип
type InferPropType<T> = [T] extends [null]
  ? any // null type => any
  : [T] extends [{ type: null | true }]
    ? any
    // Если разработчик использовал PropType<T>, вытаскиваем T
    : [T] extends [ObjectConstructor | { type: ObjectConstructor }]
      ? Record<string, any>
      : [T] extends [BooleanConstructor | { type: BooleanConstructor }]
        ? boolean
        // И так далее для String, Number, Array...
        : T extends Prop<infer V, infer D>
          ? unknown extends V ? D : V
          : T

// 3. ExtractPropTypes собирает все воедино, разделяя ключи на обязательные и опциональные
export type ExtractPropTypes<O> = {
  // Обязательные ключи (required: true)
  [K in RequiredKeys<O>]: InferPropType<O[K]>
} & {
  // Опциональные ключи
  [K in OptionalKeys<O>]?: InferPropType<O[K]>
}
```

Ключевой момент здесь: TypeScript разделяет объект на два (Required и Optional) через `Intersection (&)`. Если проп имеет `required: true`, он попадает в первый блок, иначе — во второй (со знаком `?`).

## 5. Оптимизации и Edge Cases (Подводные камни)

1. **Boolean Edge Case:** Во Vue булевы пропсы имеют особое поведение. Если проп не передан, он по умолчанию `false`, а не `undefined` (если нет `default`). Из-за этого `BooleanConstructor` в типах обрабатывается отдельно, чтобы TS не ругался на отсутствие пропа, даже если у него нет `required: true`.
2. **Function as Prop:** Когда проп — это функция, синтаксис `type: Function` в рантайме конфликтует с вызовом функции `default()`. Разработчикам приходится писать `type: Function as PropType<() => void>`. Извлечение `InferPropType` должно различать функцию-конструктор и реальную функцию.
3. **Производительность:** `ExtractPropTypes` — очень "тяжелый" тип. В компонентах с десятками пропсов он вызывает значительную задержку при компиляции. Именно поэтому в Composition API появился `defineProps<{ foo: string }>()` (Type-based declaration) — он работает в обратную сторону: компилятор Vue берет легкий TS-тип и генерирует из него рантайм-объект, избавляя TS от необходимости парсить "тяжелые" условные типы `ExtractPropTypes`.

## Связанное

- [[TypeScript with Vue]]
