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

# `defineProps` and `defineEmits` Macros

> Версия исходников · [Vue 3.5.47 · resolveType.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/resolveType.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Поиск:** `compileScript` обходит top-level AST и ищет `CallExpression` с `callee.name === 'defineProps' | 'defineEmits'`; найденный узел удаляется из тела `setup` (`s.remove`).
- **Два источника декларации:** рантайм-аргумент копируется срезом исходника (`source.slice(arg.start, arg.end)`), type-only — конвертируется `resolveRuntimePropsFromType` в объект `{ prop: { type: X } }`.
- **Результат:** объявления попадают в `props`/`emits` объекта компонента, а не в тело `setup()`.
- **Hoisting-инвариант:** объявление пропсов поднимается в область модуля, поэтому ссылки на локальные переменные `<script setup>` внутри `defineProps({...})` запрещены (ошибка компиляции).
- **Внешние типы (3.3+):** тип из импортированного файла резолвится легковесным AST-резолвером (чтение и парсинг файла) без запуска `tsc` и языкового сервера.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[defineProps] --> B{Has TS Type Argument?}

    B -->|"Yes: defineProps<Type>()"| C[Type AST Resolution]
    C --> D[Generate Runtime Object from Type AST]
    D --> E[Inject into Component `props` Option]

    B -->|"No: defineProps({...})"| F[Extract AST Node]
    F --> G[Move argument to `props` Option]

    E & G --> H["Remove macro from setup() body"]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/script/resolveType.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/resolveType.ts) — движок вычисления TS-типов (Type Resolver).
- [`packages/compiler-sfc/src/compileScript.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileScript.ts) — обработка макросов.

## 4. Разбор реализации (Code Deep Dive)
При парсинге AST файла, компилятор ищет узлы `CallExpression` с идентификаторами `defineProps` или `defineEmits`.

```typescript
// script/context.ts
if (
  node.type === 'CallExpression' &&
  node.callee.type === 'Identifier' &&
  node.callee.name === 'defineProps'
) {
  // Нашли макрос!

  if (node.typeParameters) {
    // 1. Type-only декларация (TS)
    // defineProps<{ msg: string }>()
    const typeNode = node.typeParameters.params[0]
    const runtimeProps = resolveRuntimePropsFromType(typeNode)
    ctx.propsRuntimeDecl = runtimeProps // Сгенерированный код объекта: { msg: { type: String } }
  } else {
    // 2. Runtime декларация
    // defineProps({ msg: String })
    const argNode = node.arguments[0]
    ctx.propsRuntimeDecl = source.slice(argNode.start, argNode.end)
  }

  // Удаляем макрос из тела setup()
  s.remove(node.start, node.end)
}
```

После извлечения, данные подставляются в генерацию объекта компонента:

```javascript
// Результат компиляции
export default {
  props: /* injected props definition */,
  setup(__props) {
    // Тело скрипта без defineProps
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **External Type Resolution**: Самая сложная часть — если `defineProps` ссылается на тип из другого файла (`import { Props } from './types'`). Компилятору `compiler-sfc` приходится лезть в файловую систему, читать другой файл, парсить его AST и разрешать тип (Type Inference/Resolution). Во Vue 3.3+ реализован легковесный AST-резолвер типов, который работает без полного сервера TypeScript (tsc), чтобы сохранить производительность.
- **Hoisting**: Объекты из `defineProps` не должны иметь доступ к локальным переменным `<script setup>`, потому что они поднимаются (hoisted) в область видимости определения компонента. Компилятор выдаст ошибку, если в `defineProps({ a: localVar })` использовать локальную переменную.

## Связанное

- [[SFC]] — канон темы
