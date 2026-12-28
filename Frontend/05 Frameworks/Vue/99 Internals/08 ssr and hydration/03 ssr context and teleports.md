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

# SSR Context and Teleports

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Server-Side Rendering (SSR)]].
> Версия исходников · [Vue 3.5.47 · render.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/render.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## Концепция и Архитектура (Mental Model)

- **`SSRContext` — объект на запрос**, инжектится в `appContext.provides` под ключом `ssrContextKey` при `renderToString(app, ctx)`; компоненты достают его через inject, а не через глобальный стейт.
- **Поля контекста** расширяются по мере рендера: `ctx.teleports` (селектор → HTML), плюс то, что дописывают head-менеджеры и CSS-collector.
- **`TeleportImpl.ssrRender`** берёт `vnode.props.to`, создаёт отдельный буфер, рендерит детей в него (`renderChildren(vnode, teleportBuffer.push, ...)`) и конкатенирует результат в `context.teleports[target]`; без `to` дети рендерятся инлайн в основной `push`.
- **Сборка страницы** — на стороне рантайма/Nuxt: плейсхолдер в `index.html` заменяется на `ctx.teleports[selector]`.

## Визуализация

```mermaid
classDiagram
    class SSRContext {
        +teleports: Record~string, string~
        +modules: Set~string~
        +req: Request
        +res: Response
        +onRendered(fn: Function)
    }

    class TeleportComponent {
        +ssrRender()
    }

    class PageRenderer {
        +renderToString()
    }

    PageRenderer --> SSRContext : Creates
    TeleportComponent --> SSRContext : Pushes HTML chunk to context.teleports[target]
    SSRContext --> PageRenderer : Returns teleports for final string assembly
```

## Списки исходного кода

- [`packages/server-renderer/src/render.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/server-renderer/src/render.ts) (Создание SSRContext)
- [`packages/runtime-core/src/components/Teleport.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Teleport.ts) (SSR имплементация Телепорта)

## Разбор реализации

`SSRContext` инжектируется при вызове `renderToString(app, context)`.

```typescript
// Пример пользовательского использования
const ctx = { teleports: {} }
const html = await renderToString(app, ctx)

// ctx.teleports['#modal-root'] теперь содержит строку с HTML модалки
finalHtml = finalHtml.replace('<!--modal-root-->', ctx.teleports['#modal-root'])
```

Под капотом реализации `<Teleport>` для сервера:

```typescript
// packages/runtime-core/src/components/Teleport.ts (SSR ветка)
export const TeleportImpl = {
  __isTeleport: true,

  process(n1, n2, container, ...) { /* Клиентский рендеринг */ },

  ssrRender(
    vnode: VNode,
    push: (item: any) => void,
    parentComponent: ComponentInternalInstance,
    attrs: Data,
    parentSuspense: SuspenseBoundary | null
  ) {
    const target = vnode.props && vnode.props.to
    if (!target) {
      // Если target нет, рендерим инлайн
      renderChildren(vnode, push, parentComponent)
      return
    }

    // Достаем ssrContext
    const context = parentComponent.appContext.provides[ssrContextKey]
    const teleports = context.teleports || (context.teleports = {})

    // Создаем отдельный буфер для этого телепорта
    const teleportBuffer = createBuffer()

    // Рендерим дочерние элементы телепорта в ЕГО буфер, а не в основной push!
    renderChildren(vnode, teleportBuffer.push, parentComponent)

    // Сохраняем буфер в контекст по селектору
    teleports[target] = (teleports[target] || '') + unrollBuffer(teleportBuffer)
  }
}
```

## Оптимизации и Edge Cases

1.  **Multiple Teleports to Same Target:** Обратите внимание на `(teleports[target] || '') + ...`. Если несколько компонентов телепортируют контент в `#modals`, Vue конкатенирует их в порядке рендеринга дерева компонентов.
2.  **Disabled Teleports:** `<Teleport :disabled="true">`. В этом случае SSR должен отрендерить контент прямо в основной поток (буфер родителя), игнорируя SSR Context, чтобы HTML находился в правильном месте при клиентской гидратации.
3.  **Client Hydration Mismatch:** На клиенте при гидратации Teleport работает особым образом. Он ищет свой целевой контейнер (через `querySelector(target)`) и гидратирует элементы прямо внутри него. Если серверный фреймворк (например, Vite/Nuxt) забыл вставить `ctx.teleports` в итоговый HTML, клиентский Teleport не найдет DOM-узлы для гидратации и создаст их с нуля, что может вызвать мигание (FOUC).

## Связанное

- [[Server-Side Rendering (SSR)]]
