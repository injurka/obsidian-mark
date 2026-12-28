---
type: internal
tags:
  - vue/internals
  - vue/internals/sfc
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[SFC]]"
---

# Generic Components Types (`<script setup generic>`)

> Версия исходников · [Vue 3.5.47 · parse.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Хранение:** `generic` — обычный атрибут блока `script setup`, попадает в `SFCScriptBlock.attrs` сырой строкой (`"T extends Item"`); в JS-рантайм не проецируется.
- **Кто делает работу:** Volar/vue-tsc генерирует виртуальный `.ts`, где дефолтный экспорт оборачивается в дженерик-сигнатуру `<T>(__VLS_props: ..., __VLS_ctx: ..., __VLS_expose: ...) => ...`.
- **Вывод:** при использовании `<MyList :items="[{ id: 1 }]" />` TypeScript инстанцирует `T` из фактического аргумента и проверяет остальные пропсы и слоты относительно него.
- **Парсинг значения:** строка разбирается как есть, без попытки интерпретировать `<`/`>` как разметку; поддерживаются списки через запятую (`generic="T, U extends string"`).
- **Разделение ответственности:** `compiler-sfc` остаётся type-agnostic, всё, что касается дженериков, — зона языкового сервера.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[`<script setup generic='T'>`] --> B[Compiler SFC]
    B -->|Extract| C(generic: 'T')
    B -->|Compile JS| D[Runtime Component Object]
    B -->|Type Generation| E[Volar / vue-tsc]
    E --> F["Generate `(props: Props<T>) => RenderFunction`"]
    D -.->|No impact| G[Browser]
    F -.->|Type hints| H[IDE]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/parse.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/parse.ts) — извлечение атрибута `generic`.
- Реализация типогенерации находится не в ядре Vue, а в **Vue Language Tools (Volar)** / **vue-tsc**.

## 4. Разбор реализации (Code Deep Dive)
Парсер извлекает строку `generic` из тега.

```typescript
// SFCDescriptor
export interface SFCScriptBlock {
  // ...
  attrs: Record<string, string | true>
  // ...
}

// В parse.ts
if (node.props.some(p => p.name === 'generic')) {
  // Сохраняется просто как строка "T extends Item"
}
```

Магия происходит в Volar/vue-tsc. Когда мы пишем `<script setup generic="T">`, Volar генерирует виртуальный `.ts` файл для проверки типов. Он оборачивает класс/функцию компонента в Generic сигнатуру:

```typescript
// То, как Volar видит компонент внутри (Virtual File)
export default <T>(
  __VLS_props: { items: T[] } & VLS_PublicProps,
  __VLS_ctx: SetupContext,
  __VLS_expose: (exposed: {}) => void
) => {
  // Тело script setup
  const items = __VLS_props.items;
  return {} as VLS_RenderFunctionReturn;
}
```

Благодаря этому, когда мы используем этот компонент в шаблоне родителя `<MyList :items="[{ id: 1 }]" />`, TypeScript (через плагин) выводит тип `T` как `{ id: number }` и проверяет остальные пропсы или слоты на основе этого вывода.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Разделение рантайма и типов**: Атрибут `generic` вообще не попадает в итоговый бандл. Это гениальное решение Vue: делегировать всю работу с дженериками языковому серверу (Volar), оставив `compiler-sfc` максимально быстрым. `compiler-sfc` просто сохраняет этот атрибут для сторонних тулзов.
- **Множественные дженерики**: Поддерживается перечисление нескольких типов через запятую `generic="T, U extends string"`. Парсить этот синтаксис внутри XML-подобного атрибута сложно (могут быть символы `<`, `>`), поэтому используется простой сырой строковый парсинг и передача строки "как есть" в компилятор TypeScript.

## Связанное

- [[SFC]] — канон темы
