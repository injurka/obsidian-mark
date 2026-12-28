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

# `defineModel` Macro Internals

> Версия исходников · [Vue 3.5.47 · defineModel.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/defineModel.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Что делает макрос:** `processDefineModel` берёт имя модели (`modelValue` по умолчанию) и опции, добавляет `props` (`<name>: <options>`) и `emits` (`"update:<name>"`), а вызов заменяет на `_useModel(__props, "<name>")`.
- **Рантайм:** `useModel` возвращает `customRef` с `get() { track(); return props[name] }` и `set(v) { emit('update:' + name, v) }`; локального состояния нет — источник истины остаётся в родителе.
- **Модификаторы:** при `const [model, modifiers] = defineModel()` компилятор генерирует возврат кортежа, а не одиночного ref.
- **Каст значений:** `.trim`/`.number` применяются в сгенерированном коде до `emit`; глубокая реактивность для Object/Array включается по объявленному типу.
- **Ограничения:** деструктуризация `model.value` и мутация вложенных полей объекта не триггерят `set` — сеттер видит только присваивание самому ref.

## 2. Визуализация (Mermaid)
```mermaid
flowchart LR
    A["const count = defineModel()"] --> B(Compiler SFC)
    B --> C[Inject 'modelValue' to props]
    B --> D[Inject 'update:modelValue' to emits]
    B --> E["Generate useModel() ref in setup"]
    E --> F[count.value = 2]
    F -->|Triggers Setter| G["emit('update:modelValue', 2)"]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/script/defineModel.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/defineModel.ts) — логика развертывания макроса `defineModel`.
- [`packages/runtime-core/src/helpers/useModel.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/helpers/useModel.ts) — рантайм хелпер `useModel`.

## 4. Разбор реализации (Code Deep Dive)
На уровне `compiler-sfc`, когда парсер встречает `defineModel`, он собирает информацию о типе и имени (по умолчанию `modelValue`).

```typescript
// Исходный код: const model = defineModel<string>('title', { default: 'vue' })

// compiler-sfc/src/script/defineModel.ts (упрощенно)
function processDefineModel(node, ctx) {
  const modelName = node.arguments[0] || '"modelValue"';
  const modelOptions = node.arguments[1] || '{}';

  // 1. Добавляем в пропсы компонента
  ctx.propsRuntimeDecl.push(`${modelName}: ${modelOptions}`);

  // 2. Добавляем в emits компонента
  ctx.emitsRuntimeDecl.push(`"update:${modelName}"`);

  // 3. Заменяем макрос в коде на вызов рантайм хелпера
  s.overwrite(node.start, node.end, `_useModel(__props, ${modelName})`);
}
```

В рантайме генерируется вызов `useModel(__props, 'title')`.

```typescript
// runtime-core/src/helpers/useModel.ts
export function useModel(props, name) {
  const i = getCurrentInstance()

  return customRef((track, trigger) => {
    return {
      get() {
        track()
        return props[name]
      },
      set(value) {
        i.emit(`update:${name}`, value)
        // Локальное обновление немедленно, если не используется modifiers
      }
    }
  })
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Деструктуризация**: `defineModel` возвращает `ref`. Если его деструктурировать (`const { value } = defineModel()`), реактивность потеряется, как и у обычного `ref`.
- **Локальная мутация массива/объекта**: Если `defineModel` хранит объект, изменение его внутреннего свойства (`model.value.prop = 1`) не триггерит setter и `emit`. Поэтому в Vue добавили специальные модификаторы, а компилятор генерирует глубокое отслеживание, если указан тип Object/Array, либо советует использовать иммутабельное обновление.
- **Modifiers**: Компилятор также парсит модификаторы (например, `v-model.trim`) и возвращает кортеж `[model, modifiers] = defineModel()`. Для этого AST-трансформер усложняется, возвращая массив из хелпера.

## Связанное

- [[SFC]] — канон темы
