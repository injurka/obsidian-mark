---
type: internal
tags:
  - vue/internals
  - vue/internals/ssr
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Server-Side Rendering (SSR)]]"
---

# Compiler SSR Transforms

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · index.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-ssr/src/index.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **Тот же core-пайплайн, другой codegen:** при `ssr: true` подключается `@vue/compiler-ssr` и переписывает узлы в вызовы `_push(...)`.
- **`ssrTransformElement`** собирает статический каркас тега как pre-string, динамические биндинги отдаёт `ssrRenderAttrs`, затем `context.replaceNode(createSSRStringNode(...))` подменяет узел на `SSR_NODE` для codegen.
- **Компоненты не инлайнятся в строку:** генерируется `_ssrRenderComponent(resolveComponent(...), props, slots, parent)` — вложенный компонент сохраняет свой lifecycle и буфер.
- **Директивы** (`v-if`/`v-for`/`v-model`) дают ветвления и циклы `_push`: строки нельзя склеить «насквозь» при вложенных компонентах и слотах.

## Визуализация

```mermaid
sequenceDiagram
    participant SFC as SFC Template
    participant Parser as Compiler Parser
    participant Transform as SSR Transform Phase
    participant Codegen as SSR Codegen

    SFC->>Parser: <div>{{ msg }} <Comp/></div>
    Parser->>Transform: AST (Abstract Syntax Tree)
    Transform->>Transform: Hoist Static Strings
    Transform->>Transform: Replace VNode ops with SSR ops (ssrInterpolate)
    Transform->>Codegen: Transformed AST
    Codegen-->>SFC: push(div) push(ssrRenderComponent) push(/div)
```

## Списки исходного кода

- [`packages/compiler-ssr/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-ssr/src/index.ts): Точка входа SSR компилятора.
- [`packages/compiler-ssr/src/transforms/ssrTransformComponent.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-ssr/src/transforms/ssrTransformComponent.ts): Трансформация вызовов компонентов.
- [`packages/compiler-ssr/src/transforms/ssrTransformElement.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-ssr/src/transforms/ssrTransformElement.ts): Превращение обычных HTML-элементов в строковые литералы.

## Разбор реализации

Рассмотрим трансформацию обычного элемента с интерполяцией.

```typescript
// packages/compiler-ssr/src/transforms/ssrTransformElement.ts (упрощенно)

export function ssrTransformElement(node: PlainElementNode, context: TransformContext) {
  // На этапе трансформации мы собираем статические куски HTML (pre-strings)
  // и динамические вставки (динамические атрибуты, интерполяции).

  let templateString = `<${node.tag}`

  // Компиляция статических атрибутов
  for (const prop of node.props) {
    if (prop.type === NodeTypes.ATTRIBUTE) {
      templateString += ` ${prop.name}="${prop.value.content}"`
    }
  }
  templateString += `>`

  // Добавляем вызов `ssrRenderAttrs` для динамических биндингов (v-bind)
  // В Codegen это превратится в: _push('<div' + _ssrRenderAttrs(attrs) + '>')

  // ... обработка детей ...

  templateString += `</${node.tag}>`

  // node заменяется на специальный SSR_NODE, который генератор кода (Codegen)
  // преобразует в вызовы конкатенации строк.
  context.replaceNode(createSSRStringNode(templateString))
}
```

Для компонентов генерируется вызов `_ssrRenderComponent`:

```javascript
// Результат компиляции шаблона: <div><MyComp :foo="bar" /></div>
export function ssrRender(_ctx, _push, _parent, _attrs) {
  const _component_MyComp = resolveComponent("MyComp")

  _push(`<div${_ssrRenderAttrs(_attrs)}>`)

  _push(_ssrRenderComponent(_component_MyComp, { foo: _ctx.bar }, null, _parent))

  _push(`</div>`)
}
```

## Оптимизации и Edge Cases

1.  **Block Inlining (Схлопывание блоков):** Компилятор пытается объединить максимально длинные цепочки статического HTML. Вместо множества вызовов `_push('<div>'); _push('<span>');` генерируется один `_push('<div><span>')`.
2.  **Слоты как функции-генераторы:** В SSR слоты компонента передаются не как VNode-массивы, а как функции, которые принимают `_push` буфер. Когда дочерний компонент решает отрендерить слот, он вызывает эту функцию, передавая ей свой буфер записи. Это позволяет избежать создания "промежуточных" массивов и рендерить слот прямо в общий поток.
3.  **V-Model на сервере:** Директива `v-model` на обычных инпутах компилируется в жесткий биндинг атрибута `value` (или `checked` для чекбоксов), игнорируя слушатели событий (`@input`), так как события на сервере не работают.

## Связанное

- [[Server-Side Rendering (SSR)]]
