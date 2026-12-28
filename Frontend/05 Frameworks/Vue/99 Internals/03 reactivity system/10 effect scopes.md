---
type: internal
tags:
  - vue/internals
  - vue/internals/reactivity
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Как effectScope владеет ресурсами

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · effectScope.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effectScope.ts). Примеры показывают поведение этой версии.

## Остановить группу и сохранить независимый эффект

```js
import { effectScope, ref, watchSyncEffect, onScopeDispose } from 'vue'

const quantity = ref(1)
const parent = effectScope()
const events = []
let detached
parent.run(() => {
  watchSyncEffect(() => { events.push('card ' + quantity.value) })
  onScopeDispose(() => events.push('close card'))
  effectScope().run(() => onScopeDispose(() => events.push('close child')))
  detached = effectScope(true)
  detached.run(() => {
    watchSyncEffect(() => { events.push('cart ' + quantity.value) })
  })
})
parent.stop()
quantity.value++
detached.stop()
console.log(events)
```

Сначала оба наблюдателя выводят единицу. При остановке родителя появляются «close card» и «close child». После изменения количества осталась только запись «cart 2». Отдельную область корзины завершает её собственный владелец.

## Как собираются эффекты

Схема показывает регистрация и завершение эффектов одной области.

```mermaid
flowchart TD
  A["scope.run активирует область"] --> B["Создание ReactiveEffect в этой области"]
  B --> C["Добавить эффект в scope.effects"]
  C --> D["Восстановить прежнюю область в finally"]
  D --> E["scope.stop помечает область неактивной"]
  E --> F["Остановить эффекты"]
  F --> G["Вызвать зарегистрированные очистки"]
  G --> H["Остановить присоединённые дочерние области"]
```

`activeEffectScope` указывает на текущую область. При вложенном вызове `run` предыдущее значение сохраняется и восстанавливается после синхронного выхода. Область с `detached: true` не добавляется в обычный список потомков. У неё остаётся собственный жизненный цикл.

В `stop` флаг `_active` снимается **до** обхода эффектов. После остановки эффектов очищаются списки, выполняются обработчики `onScopeDispose` и останавливаются связанные дочерние области. При самостоятельной остановке дочерняя область также убирается из списка родителя.

## Наблюдатели и вычисляемые значения

В обычном `setup` наблюдатели и эффект рендера связаны с областью компонента. В Vue 3.5 `ComputedRefImpl` сам является подписчиком. Если ссылка на вычисление сохранилась, оно может быть прочитано и после завершения области. Потеря последнего активного читателя отключает отслеживание его входов по отдельному механизму.

Обычный `scope.run(async () => ...)` не распространяет контекст автоматически на произвольное продолжение после `await`. Для таймера или внешней подписки зарегистрируй очистку, пока владелец известен. Остановка реактивного эффекта сама по себе не удаляет слушатель DOM.

[[on cleanup]] · [[12 memory leaks prevention]] · [[unmount and teardown]]

## Ссылки на исходный код

- [`packages/reactivity/src/effectScope.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effectScope.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts)
