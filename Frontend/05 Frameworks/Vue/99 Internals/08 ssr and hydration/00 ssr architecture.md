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

# Server-Side Rendering (SSR) Architecture

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · renderToString.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/renderToString.ts). Листинги упрощены для разбора.

## Концепция и Архитектура (Mental Model)

- **Два пакета, две фазы.** `@vue/compiler-ssr` — AOT: шаблон превращается в функцию конкатенации строк. `@vue/server-renderer` — runtime: исполняет `ssrRender`, держит SSR Context, резолвит асинхронные границы и собирает результат в строку или стрим.
- **Инвариант серверного рендера:** статические части не становятся VNode. `ssrRender(proxy, push, instance, ...)` пишет чанки прямо в буфер через `push`, минуя аллокацию VNode-объектов и обход дерева.
- **Fallback-путь** (ручная render-функция без `ssrRender`): `renderComponentRoot` строит VNode-поддерево, `renderVNode(push, subTree, instance)` рекурсивно сериализует его в строки — на порядок дороже по CPU и памяти.
- **Память:** результат живёт как массив чанков (V8 ConsString / join в конце), а не как одна растущая строка; стрим отдаёт те же чанки по мере готовности.

## Визуализация

```mermaid
flowchart TD
    subgraph Build Phase
        A[SFC .vue] --> B(compiler-sfc)
        B --> C{SSR Target?}
        C -- Yes --> D(compiler-ssr)
        C -- No --> E(compiler-dom)
        D --> F[String-concatenating Render Fn]
        E --> G[VNode-returning Render Fn]
    end

    subgraph Server Runtime
        H[Incoming HTTP Request] --> I(server-renderer)
        I --> J[SSR Context Creation]
        J --> F
        F --> K{Async Boundaries?}
        K -- Yes --> L[Resolve Async Component/Suspense]
        K -- No --> M[Buffer / Stream Chunk]
        L --> M
        M --> N[HTML String / ReadableStream]
    end
```

## Списки исходного кода

- [`packages/server-renderer/src/renderToString.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/renderToString.ts): Точка входа для строкового рендеринга.
- [`packages/compiler-ssr/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-ssr/src/index.ts): Компилятор SSR.
- [`packages/runtime-core/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiCreateApp.ts): Разделение `mount` и `hydrate`.

## Разбор реализации

Когда компонент рендерится на сервере, Vue вызывает не стандартную `render` функцию, а `ssrRender`.

```typescript
// packages/server-renderer/src/render.ts (упрощенно)
export function renderComponentVNode(
  vnode: VNode,
  parentComponent: ComponentInternalInstance | null,
  slotScopeId: string | null,
  push: (item: any) => void, // Функция записи чанков HTML
  parentSuspense: SuspenseBoundary | null
) {
  const instance = createComponentInstance(vnode, parentComponent, parentSuspense)
  setupComponent(instance)

  // Вызов специальной SSR-рендеринг функции компонента
  if (instance.ssrRender) {
    // ssrRender напрямую пушит строки в буфер `push`, минуя создание VNodes
    instance.ssrRender(
      instance.proxy,
      push,
      instance,
      /* ... */
    )
  } else {
    // Fallback: если ssrRender нет (например, render-функция написана руками),
    // рендерим VNode дерево и затем сериализуем его в строку
    const subTree = renderComponentRoot(instance)
    renderVNode(push, subTree, instance)
  }
}
```

**Разница в подходах:**
Если мы используем `ssrRender`, сгенерированный компилятором, мы просто складываем строки:
`push('<div>' + ssrInterpolate(msg) + '</div>')`
Если fallback (ручная render функция), мы создаем объект `VNode { type: 'div', children: msg }`, а затем рекурсивно обходим его для генерации строки. Первый вариант на порядки быстрее и требует меньше памяти.

## Оптимизации и Edge Cases

1.  **Escape HTML (XSS Protection):** Функции интерполяции (типа `ssrInterpolate`) используют высокооптимизированные механизмы экранирования строк. Вместо тяжелых RegExp часто применяются быстрые проверки по ASCII-кодам.
2.  **Управление памятью:** В Node.js конкатенация строк (`a + b`) хорошо оптимизирована движком V8 (через структуры ConsString). Vue использует массив чанков, которые джойнятся или стримятся, что предотвращает аллокацию гигантских монолитных строк до самого конца рендеринга.
3.  **Cross-Request State Pollution:** Это классический подводный камень SSR. Vue решает его строгой изоляцией стейта: реактивные хранилища (Pinia, Vuex) и инстансы `app` создаются **для каждого запроса заново** (через фабрику `createApp`), а не переиспользуются как синглтоны.

## Связанное

- [[Server-Side Rendering (SSR)]]
