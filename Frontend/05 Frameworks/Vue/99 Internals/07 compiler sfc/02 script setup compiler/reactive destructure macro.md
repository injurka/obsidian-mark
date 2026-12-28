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

# Reactive Props Destructure

> Версия исходников · [Vue 3.5.47 · definePropsDestructure.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/definePropsDestructure.ts). Листинги упрощены для разбора.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Триггер:** `VariableDeclarator`, у которого `init` — вызов `defineProps`, а `id` — `ObjectPattern`.
- **Реестр алиасов:** `propsAliases: Map<localName, key>` плюс `defaultValues` (из `AssignmentPattern`, то есть `{ bar = 1 }`); сама деструктуризация удаляется из выхода.
- **Переписывание:** `estree-walker` заменяет все использования локального имени на `__props.<key>`, кроме позиций ключей объекта (`isObjectKey`).
- **Defaults:** значения по умолчанию переносятся в декларацию пропсов (`props: { bar: { default: 1 } }`), а не остаются в теле.
- **Scope-трекер:** при shadowing (`const foo = ...` во вложенной функции) замена не производится — компилятор ведёт учёт областей видимости во время обхода.
- **Передача по значению:** в `watch(msg)` уйдёт примитив; компилятор переписывает обращения в коллбеках (`() => __props.msg`), но геттер из значения не делает.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A["const { msg = 'hi' } = defineProps()"] --> B[Babel Parser]
    B --> C[AST Analysis]
    C --> D[Identify 'msg' as Prop Binding]
    C --> E[Extract default value 'hi']
    D & E --> F[AST Traversal / MagicString]
    F --> G[Replace 'msg' with '__props.msg' in script]
    F --> H[Move default value to component runtime options]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/script/definePropsDestructure.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/script/definePropsDestructure.ts) (исторически, также интеграция прямо в `compileScript.ts`).

## 4. Разбор реализации (Code Deep Dive)
При парсинге AST `compiler-sfc` находит узел `VariableDeclarator`, у которого `init` (правая часть) — это вызов `defineProps`.
Если левая часть (`id`) — это `ObjectPattern` (деструктуризация), компилятор начинает регистрацию алиасов.

```typescript
// Исходный код: const { foo, bar = 1 } = defineProps<{ foo: string, bar?: number }>()

// AST анализ (упрощенно)
const propsAliases = new Map<string, string>() // { 'foo': '__props.foo', 'bar': '__props.bar' }
const defaultValues = {} // { 'bar': 1 }

if (node.id.type === 'ObjectPattern') {
  for (const prop of node.id.properties) {
    const key = prop.key.name
    let localName = key

    // Обработка значений по умолчанию: { bar = 1 }
    if (prop.value.type === 'AssignmentPattern') {
      localName = prop.value.left.name
      defaultValues[key] = source.slice(prop.value.right.start, prop.value.right.end)
    }

    propsAliases.set(localName, key)
  }

  // Удаляем деструктуризацию из рантайм-кода
  s.remove(node.start, node.end)
}

// Замена всех использований 'foo' на '__props.foo' с помощью Walk (estree-walker)
walk(ast, {
  enter(node) {
    if (node.type === 'Identifier' && propsAliases.has(node.name)) {
      // Исключаем случаи, когда Identifier - это ключ объекта, а не значение
      if (!isObjectKey(node)) {
         s.overwrite(node.start, node.end, `__props.${propsAliases.get(node.name)}`)
      }
    }
  }
})
```

Значения по умолчанию (defaults) аккуратно выносятся и добавляются к декларации макроса или компилируются в отдельный рантайм-объект `withDefaults` / `props: { default: ... }`.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Lexical Scope Conflicts**: Если внутри функции создать локальную переменную с таким же именем (Shadowing), компилятор должен понять это и **не** заменять её на `__props`. Для этого используется легковесный трекер областей видимости (Scope Tracker) во время обхода AST (walk).
- **Function passing**: Если передать деструктурированную пропсу в функцию (`watch(msg, ...)`), передастся примитивное значение (строка), и `watch` не сработает. Компилятор знает об этом, поэтому при обращении в коллбеках реактивность сохраняется (заменяется на функцию `() => __props.msg`), но при передаче примитивов разработчику нужно использовать паттерн `watch(() => msg)`.

## Связанное

- [[SFC]] — канон темы
