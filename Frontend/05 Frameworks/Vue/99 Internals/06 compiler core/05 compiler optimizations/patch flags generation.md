---
type: internal
tags:
  - vue/internals
  - vue/internals/compiler
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Compiler Optimizations & Static Hoisting]]"
---

# Генерация Patch Flags (Патч-флаги)

> Версия исходников · [Vue 3.5.47 · patchFlags.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Битовая схема (`shared/src/patchFlags.ts`):** `TEXT=1`, `CLASS=2`, `STYLE=4`, `PROPS=8`, `FULL_PROPS=16`, `NEED_HYDRATION=32`, `STABLE_FRAGMENT=64`, `KEYED_FRAGMENT=128`, `UNKEYED_FRAGMENT=256`, `NEED_PATCH=512`, `DYNAMIC_SLOTS=1024`; отрицательные `CACHED=-1`, `BAIL=-2`.
- **Сборка маски:** `transformElement` накапливает `patchFlag |= ...` по фактическим динамическим пропсам и параллельно копит `dynamicPropNames` для флага `PROPS`.
- **Передача в рантайм:** флаг идёт 4-м аргументом `createVNode`, массив имён — 5-м; проверка в `patch` — побитовое `&`.
- **Почему `CLASS`/`STYLE` отдельно:** их обновление требует merge объектов/массивов, тогда как обычные пропсы просто присваиваются.
- **`FULL_PROPS`** ставится при динамических ключах (`v-bind="obj"`), когда список имён неизвестен и нужен полный diff пропсов.

## Визуализация (Mermaid)

```mermaid
flowchart TD
    A[Template: <div class="foo" :id="dynamicId">Text</div>] --> B[Transform Phase]
    B --> C{Analyze Props}
    C -->|class is static| D[Skip class]
    C -->|:id is dynamic| E[Add PROPS patch flag]
    E --> F[Record dynamic prop name: 'id']
    B --> G[Analyze Children]
    G -->|Text is static| H[No child flags needed]

    F & H --> I[Codegen Phase]
    I --> J["createVNode('div', { class: 'foo', id: _ctx.dynamicId }, 'Text', 8 /* PROPS */, ['id'])"]

    J --> K[Runtime Patching]
    K --> L{"flag & PatchFlags.PROPS (8)"}
    L -- True --> M["Only update dynamicProps ('id')"]
    L -- False --> N[Skip props diffing]
```

## Ссылки на исходный код

- **Справочник флагов:** [`packages/shared/src/patchFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) (Enum `PatchFlags`)
- **Анализ элементов:** [`packages/compiler-core/src/transforms/transformElement.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/transformElement.ts) (Сборка флагов)

## Разбор реализации (Code Deep Dive)

Патч-флаги определены как степени двойки (powers of 2), что позволяет комбинировать их побитовым ИЛИ (`|`) и проверять побитовым И (`&`).

```typescript
// Упрощенная выдержка из shared/src/patchFlags.ts
export const enum PatchFlags {
  TEXT = 1,               // 1 << 0 (Динамический текст)
  CLASS = 1 << 1,         // 2 (Динамический class)
  STYLE = 1 << 2,         // 4 (Динамический style)
  PROPS = 1 << 3,         // 8 (Динамические атрибуты/пропсы, кроме class/style)
  FULL_PROPS = 1 << 4,    // 16 (Наличие динамических ключей, например v-bind="obj")
  NEED_HYDRATION = 1 << 5,// 32 (Нужно привязать события при SSR Hydration)
  STABLE_FRAGMENT = 1 << 6, // 64 (Фрагмент, дети которого не меняют порядок)
  KEYED_FRAGMENT = 1 << 7,  // 128 (v-for с ключами)
  UNKEYED_FRAGMENT = 1 << 8,// 256 (v-for без ключей)
  NEED_PATCH = 1 << 9,      // 512 (Особый флаг для ref или кастомных директив)
  DYNAMIC_SLOTS = 1 << 10,  // 1024

  // Отрицательные флаги для BAILOUT (пропуск диффинга)
  CACHED = -1,           // Статичный узел (создан 1 раз)
  BAIL = -2               // Выход из оптимизированного режима (например, слот отрендерен вручную)
}
```

Внутри `transformElement`, компилятор собирает маску:
```typescript
let patchFlag = 0
const dynamicPropNames: string[] = []

if (hasDynamicClass) patchFlag |= PatchFlags.CLASS
if (hasDynamicStyle) patchFlag |= PatchFlags.STYLE
if (hasDynamicProps) {
  patchFlag |= PatchFlags.PROPS
  dynamicPropNames.push(...dynamicProps)
}

// Позже в кодогенераторе (Codegen):
// Если patchFlag > 0, он передается 4-м аргументом в createVNode.
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Разделение CLASS, STYLE и PROPS:** CSS-классы и инлайн-стили вынесены в отдельные флаги (`1` и `2`). Это сделано потому, что во Vue их обновление очень частотно, и они требуют сложного мержа (слияния объектов/массивов), в отличие от обычных HTML-атрибутов (`id`, `src`), которые просто сетятся (set).
2. **Массив динамических ключей (`dynamicPropNames`):** Для флага `PROPS (8)` компилятор передает 5-м аргументом массив имён свойств, которые могут меняться (например, `['id', 'disabled']`). Рантайм-диффер пройдется *только* по этому массиву (длиной 2), проигнорировав остальные 100 статических атрибутов элемента.
3. **De-optimization (Сброс оптимизации):** Использование синтаксиса `v-bind="object"` без спецификации ключей заставляет компилятор выдать флаг `FULL_PROPS (16)`. Это означает, что компилятор не знает, какие ключи внутри `object`, поэтому рантайму придется перебирать весь объект целиком (как во Vue 2). Это стоит учитывать при оптимизации критичных участков.

## Связанное

- [[Compiler Optimizations & Static Hoisting]] — канон темы
