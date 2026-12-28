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

# Один Link в двух списках

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · dep.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts). Примеры показывают поведение этой версии.

## Какие вопросы решает структура

Пусть эффект карточки читает цену и количество, а эффект бейджа — только количество. После изменения количества нужно найти обоих читателей. При удалении карточки нужно пройти в другом направлении и снять только её подписки.

Схема показывает общая связь B и её соседи в двух списках.

```mermaid
flowchart LR
  A["A · карточка и цена"] -->|"nextDep"| B["B · карточка и количество"]
  B -->|"prevDep"| A
  B -->|"nextSub"| C["C · бейдж и количество"]
  C -->|"prevSub"| B
  X["Карточка · deps"] --> A
  Y["Количество · subs"] --> C
```

Схема показывает обычные активные эффекты, которые подписались сначала из карточки, затем из бейджа. **B** — один объект, достижимый по обеим цепочкам. При удалении B важно сохранить связь C с количеством.

## Где начало и где конец

| Поле | Роль |
| --- | --- |
| `sub.deps` и `sub.depsTail` | Первая и последняя зависимости подписчика |
| `link.prevDep` и `link.nextDep` | Соседние зависимости того же подписчика |
| `dep.subs` | Последний узел в списке подписчиков источника |
| `link.prevSub` и `link.nextSub` | Соседи среди подписчиков одного источника |
| `dep.subsHead` | Начало для отладочного прохода в DEV |
| `link.version` | Последняя учтённая версия источника |

Обход уведомлений в `Dep.notify` идёт **от хвоста** через `prevSub`. Отладочные вызовы `onTrigger` имеют отдельный проход от `subsHead` через `nextSub`. Порядок исполнения задач компонентов дальше задаёт планировщик.

## Проверка снятия связи

```js
import { reactive, watchSyncEffect } from 'vue'

const item = reactive({ price: 5, quantity: 1 })
const events = []
const stopCard = watchSyncEffect(() => {
  events.push('card ' + item.price * item.quantity)
})
const stopBadge = watchSyncEffect(() => {
  events.push('badge ' + item.quantity)
})
stopCard()
item.quantity++
item.price++
stopBadge()
console.log(events)
```

Результат — `['card 5', 'badge 1', 'badge 2']`. Остановка обходит список зависимостей карточки. Изменить соседние указатели у известного узла можно за постоянное время. Удаление всех связей эффекта требует прохода по его зависимостям.

У вычисляемого значения есть ещё один случай. При потере последнего подписчика оно может отключиться от своих источников, сохранив список зависимостей и версии для последующей проверки. За это отвечает мягкое удаление в `removeSub(link, true)`.

[[02 dependency tracking v3.4+]] · [[lazy evaluation caching]] · [[10 effect scopes]]

## Ссылки на исходный код

- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
