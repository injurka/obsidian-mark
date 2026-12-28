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

# Как Vue 3.5 обновляет зависимости при смене ветки

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · dep.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts). Примеры показывают поведение этой версии.

## Какие чтения остаются активными

В карточке цена со скидкой заменяет обычную только на время акции. После завершения акции изменения скидки уже не должны запускать вычисление видимой цены.

```js
import { reactive, watchEffect } from 'vue'

const item = reactive({ sale: true, regular: 4900, special: 4500 })
const stop = watchEffect(() => {
  console.log(item.sale ? item.special : item.regular)
}, { flush: 'sync' })
item.sale = false
item.special = 4100
item.regular = 5000
stop()
```

В консоли 4500, 4900 и 5000. Отсутствие 4100 само по себе ещё не доказывает снятие подписки. Важно, что после изменения `special` нет и повторного вывода 4900.

## Один прогон эффекта

Схема показывает удаление подписки на специальную цену после завершения акции.

```mermaid
flowchart TD
  A["prepareDeps помечает прежние Link версией -1"] --> B["Чтение sale"]
  B --> C["Dep.track переиспользует Link для sale"]
  C --> D["Чтение regular создаёт новую связь"]
  D --> E["cleanupDeps проходит список с хвоста"]
  E --> F["Link для special остался с -1 и удаляется"]
```

Схема относится к переходу с `sale: true` на `false`. Структура `Link` и счётчики версий здесь относятся к Vue 3.5. В старом имени файла сохранено упоминание 3.4, чтобы не ломать ссылки.

## Где появляется Link

В `prepareDeps` для каждой старой связи сохраняется прежний `dep.activeLink`, текущая связь временно занимает его место. Поэтому во время исполнения функции можно найти прежнее ребро без поиска по всем подписчикам.

В `Dep.track` есть три важных случая.

- Если активного подписчика нет, сбор выключен или вычисляемое значение читает само себя, регистрация пропускается.
- Если ссылка отсутствует или относится к другому подписчику, создаётся `new Link(activeSub, this)`. Он добавляется в конец списка зависимостей подписчика. Функция `addSub` учитывает, включено ли активное отслеживание.
- При `link.version === -1` старая связь получает текущую версию зависимости. Если нужно, её перемещают в конец списка. Повторное чтение того же ключа в рамках прогона не требует ещё одного узла.

В `finally` выполняется `cleanupDeps`. Связи с сохранившимся значением −1 удаляются из обоих списков, а временные `activeLink` восстанавливаются. Смена ветки меняет набор подписок только после выполнения эффекта. У отложенного наблюдателя между записью и прогоном ещё может существовать прежняя связь.

[[03 linked list subscribers]] · [[05 dirty levels]] · [[00 reactivity architecture]]

## Ссылки на исходный код

- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
