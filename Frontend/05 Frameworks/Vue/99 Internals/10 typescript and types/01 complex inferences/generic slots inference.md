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

# Generic Slots and Components Inference

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[TypeScript with Vue]].
> Версия исходников · [Vue 3.5.47 · apiSetupHelpers.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiSetupHelpers.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)

- **`generic="T"`** превращает `<script setup>` в дженерик-функцию: Volar оборачивает блок скрипта в `function<T>(...)` и прокидывает параметр из пропсов.
- **`defineSlots()` в рантайме отсутствует** — компилятор вырезает вызов; остаётся только тип слота как функции `(props) => VNode[]`.
- **Направление вывода:** `T` приходит сверху (из переданных пропсов) и уходит в slot props снизу вверх, поэтому `v-slot="{ row }"` типизируется без аннотаций.
- **Ограничение:** дженерик живёт только в типах; рантайм-проверок для `T` нет.

## 2. Визуализация (Mermaid)

```mermaid
graph TD
    subgraph ParentComponent
        A["Template: <MyTable :items='users'>"] -->|"Infers T = User"| B("Pass Props")
    end

    subgraph GenericComponent ["MyTable generic='T'"]
        B --> C{"Props: { items: T[] }"}
        C -.-> D["T is known as User"]
        D --> E{"Slots: { row: (props: { item: T }) => any }"}
    end

    subgraph ParentSlotContext
        E -->|"Call slot with item: User"| F["Template: #row='{ item }'"]
        F --> G["item is strongly typed as User!"]
    end

    style GenericComponent fill:#1a1a1a,stroke:#d35400,stroke-width:2px,color:#fff
```

## 3. Ссылки на исходный код (Source Code References)

- [`packages/runtime-core/src/apiSetupHelpers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiSetupHelpers.ts) — Типы для `defineSlots`.
- `vuejs/language-tools` (пакет `@vue/language-core`) — Трансформация `generic="T"` в виртуальный TSX.

## 4. Разбор реализации (Code Deep Dive)

В рантайме `defineSlots()` не делает абсолютно ничего (компилятор даже вырезает его из итогового кода). Вся магия происходит в типах.

```typescript
// Из runtime-core/src/apiSetupHelpers.ts

// Макрос defineSlots позволяет явно задать сигнатуры функций для слотов
export function defineSlots<
  S extends Record<string, any> = Record<string, any>
>(): StrictUnwrapSlotsType<SlotsType<S>> {
  // Рантайм имплементация — пустая заглушка (вырезается компилятором)
  return null as any
}

// Слоты в TSX моделируются как функции, возвращающие VNode массива
export type SlotsType<T extends Record<string, any> = Record<string, any>> = {
  [K in keyof T]: (
    props: T[K] // Аргументы, передаваемые в <slot v-bind="props">
  ) => VNode[] | undefined
}
```

Когда вы пишете `<script setup generic="T">`, Volar (Language Server) превращает весь блок скрипта в дженерик-функцию:

```typescript
// То, как Volar видит <script setup generic="T">
function __VLS_template<T>() {
  const props = defineProps<{ items: T[] }>()
  const slots = defineSlots<{
    default: (props: { item: T }) => any
  }>()
  // ...
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

1. **Динамические слоты:** Типизировать `<slot :name="dynamicName">` практически невозможно в строгом TypeScript, так как имя ключа становится `string`, что ломает жесткий маппинг в интерфейсе слотов. Vue позволяет оставить такие слоты как `any`.
2. **Performance Overhead:** Пробрасывание дженериков (Generics) через несколько слоев компонентов (например, Wrapper -> Table -> Row) экспоненциально увеличивает нагрузку на TypeScript Language Service. В больших монорепозиториях злоупотребление сложными дженерик-компонентами приводит к "лагам" автокомплита в IDE.
3. **Отличие от React:** В React слоты (children или рендер-пропсы) являются просто пропсами `props.children`. Во Vue слоты концептуально отделены от пропсов (хранятся в `$slots`), что требует от системы типов Vue поддерживать два параллельных канала передачи данных в компонент, усложняя внутреннюю утилиту `ComponentPublicInstance`.

## Связанное

- [[TypeScript with Vue]]
