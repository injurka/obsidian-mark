---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Suspense State Machine

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · Suspense.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Suspense.ts). Примеры показывают поведение этой версии.


## Концепция и Архитектура (Mental Model)

- **Состояние выводится из полей boundary:** `pendingBranch` (что грузится), `activeBranch` (что показано), `isInFallback`, `pendingId` (номер текущей попытки) и `deps` (счётчик незакрытых зависимостей).
- **`SuspenseImpl` — объект-реализация с `__isSuspense`, `process` и `hydrate`** (как `Teleport`), а не обычный компонент: рендерер вызывает его по `shapeFlag & ShapeFlags.SUSPENSE`.
- **Default-ветка монтируется off-DOM** в `hiddenContainer`: только так реально выполняется `async setup()` и создаются промисы; в настоящий DOM сначала идёт `fallback`.
- **Учёт зависимостей:** `registerDep` инкрементит `suspense.deps` и вешает на `asyncDep.then` декремент: `--suspense.deps === 0` запускает `resolve()`. `pendingId` — номер попытки: по нему промисы от уже сменённой ветки отбрасываются.
- **`resolve()`** размонтирует `fallback` и `move`-ит `pendingBranch` в `container`, а буферизованные в `suspense.effects` эффекты ставит в post-flush (`queuePostFlushCb(effects)`).
- **`timeout`** держит `fallback` скрытым N мс — при быстрой сети пользователь не увидит мигающий лоадер.

## Визуализация (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> Initial: mount(Suspense)
    Initial --> Pending: Есть async дети
    Initial --> Resolved: Нет async детей

    state Pending {
        renderFallback: Монтирование fallback слота
        hiddenDefault: Монтирование default слота в скрытый контейнер
    }

    Pending --> Resolved: Все зависимости (promises) RESOLVED

    state Resolved {
        moveDefault: Перенос default в реальный DOM
        unmountFallback: Удаление fallback
    }

    Resolved --> Pending: Изменился key или Suspense обновлен
```

## Ссылки на исходный код (Source Code References)
- **Реализация Suspense:** [`packages/runtime-core/src/components/Suspense.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/components/Suspense.ts)
- **Канон темы:** [[Rendering Mechanism]] — пользовательская семантика и примеры.

## Разбор реализации (Code Deep Dive)

Как и `Teleport`, `Suspense` имеет свою специфичную имплементацию.

```typescript
// packages/runtime-core/src/components/Suspense.ts

export const SuspenseImpl = {
  name: 'Suspense',
  __isSuspense: true,

  process(n1, n2, container, anchor, parentComponent, parentSuspense, ...) {
    if (n1 == null) {
      mountSuspense(n2, container, anchor, parentComponent, parentSuspense, ...)
    } else {
      patchSuspense(n1, n2, container, anchor, parentComponent, isSVG, ...)
    }
  }
}

function mountSuspense(vnode, container, anchor, parentComponent, parentSuspense, ...) {
  // 1. Создание границы Suspense (SuspenseBoundary)
  const suspense: SuspenseBoundary = (vnode.suspense = createSuspenseBoundary(
    vnode, parentSuspense, parentComponent, container, anchor, ...
  ))

  // 2. Инициализация (Resolve слотов)
  const { content, fallback } = normalizeSuspenseChildren(vnode)
  suspense.subTree = content // default слот
  suspense.fallbackTree = fallback

  // 3. Монтирование Default ветки!
  // Да, мы рендерим default слот СРАЗУ, но в СКРЫТЫЙ контейнер (Off-DOM).
  // Это нужно, чтобы "пнуть" async setup() у детей и заставить их вернуть Promises.
  const hiddenContainer = document.createElement('div')
  suspense.isResolving = true

  mountChildren(suspense.subTree, hiddenContainer, null, parentComponent, suspense)

  // 4. Оценка состояния
  suspense.isResolving = false
  if (suspense.deps > 0) {
    // Если в процессе монтирования default ветки кто-то зарегистрировал зависимость
    // (например, компонент вернул Promise из async setup)
    // Монтируем fallback в реальный DOM
    mountChildren(suspense.fallbackTree, container, anchor, parentComponent, parentSuspense)
    suspense.state = SuspenseState.PENDING
  } else {
    // Асинхронностей нет. Просто переносим default ветку в реальный DOM.
    move(suspense.subTree, container, anchor, MoveType.ENTER)
    suspense.state = SuspenseState.RESOLVED
  }
}

export function registerSuspenseInstance(
  instance: ComponentInternalInstance,
  suspense: SuspenseBoundary
) {
  // Эта функция вызывается из `setupStatefulComponent`, когда `setup` возвращает Promise
  suspense.deps++ // Увеличиваем счетчик ожидающих компонентов

  instance.asyncDep!.then(() => {
    suspense.deps--
    if (suspense.deps === 0) {
      // Все промисы завершились! Переключаем состояние.
      suspense.resolve()
    }
  })
}
```

## Оптимизации и Edge Cases (Подводные камни)

- **Монтирование в фоне (Off-DOM rendering):** Вы можете спросить: "Зачем рендерить default-слот до того, как загрузятся данные?". Дело в том, что в Vue (в отличие от React Concurrent Mode) рендеринг — это способ "обхода" дерева для поиска зависимостей. Если не запустить `render()` (в скрытом контейнере), Vue никогда не вызовет `async setup()` дочерних компонентов, и промисы просто не создадутся! Это называется *Waterfalling*. Suspense запускает рендер, собирает все `Promises` по всему поддереву, а в реальный DOM вставляет `fallback`. Когда все промисы готовы, скрытый DOM вставляется на страницу (очень быстрая операция `Node.insertBefore`).
- **Событие Timeout:** Если `fallback` появляется слишком быстро (на 50мс), это вызывает мерцание экрана. У Suspense есть `timeout` пропс (например, `timeout="200"`). `<Suspense>` задержит показ `fallback` на 200мс. Если данные загрузятся за 100мс, пользователь вообще не увидит лоадер (сразу контент). Если загрузка долгая, через 200мс появится лоадер.
- **Error Handling (Интеграция с ErrorBoundary):** Если один из `async setup()` выбросит исключение (`reject`), Suspense перехватит его через `onErrorCaptured`. Компонент перейдет в состояние ошибки. Suspense часто используется в паре с хуком обработки ошибок для показа UI ошибки вместо лоадера.
