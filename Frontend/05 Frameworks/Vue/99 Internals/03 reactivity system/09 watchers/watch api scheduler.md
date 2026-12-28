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

# Как watch попадает в очередь

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · watch.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts). Примеры показывают поведение этой версии.

## Два слоя одной подписки

Пусть пользователь быстро переключает два товара. Для наблюдателя важны и момент чтения источника, и момент вызова пользовательской функции. Возможность поставить задачу в очередь ещё не означает, что callback будет вызван.

```js
import { watch, ref, nextTick } from 'vue'

const id = ref('42')
const values = []
const stop = watch(id, (value, old) => values.push([old, value]))
id.value = '43'
id.value = '42'
await nextTick()
console.log(values.length)
id.value = '44'
await nextTick()
stop()
console.log(values)
```

Получатся 0 и `[['42', '44']]`. Первые две записи поставили одну задачу. Во время чтения итоговое значение совпало с прежним. Для обычного ref с примитивом не было причины вызывать callback.

## Где создаётся эффект

Схема показывает распределение обязанностей между двумя пакетами Vue.

```mermaid
flowchart TD
  A["runtime-core doWatch"] --> B["Настроить scheduler, call и augmentJob"]
  B --> C["reactivity watch создаёт getter и job"]
  C --> D["new ReactiveEffect с getter"]
  D --> E["Назначить effect.scheduler"]
  E --> F{"Режим следующего запуска"}
  F -->|sync| G["job напрямую"]
  F -->|pre| H["queueJob с PRE"]
  F -->|post| I["queuePostRenderEffect с учётом Suspense"]
```

`runtime-core/src/apiWatch.ts` настраивает правила выполнения и передаёт их в базовый `watch` из `reactivity/src/watch.ts`. Эффект создаётся с одним аргументом `getter`, планировщик назначается отдельным полем. Для `watch(source, cb)` задача получает `ALLOW_RECURSE`. Это позволяет колбэку осознанно довести состояние до устойчивого значения.

## Первый запуск отличается от следующих

| Вызов | Первое действие при обычном клиентском setup |
| --- | --- |
| `watch(source, cb)` | Синхронно прочитать источник в `oldValue` |
| `watch(source, cb, { immediate: true })` | Выполнить `job(true)` и вызвать callback |
| `watchEffect(fn)` | Выполнить тело сразу через ветку первого запуска |
| `watchPostEffect(fn)` | Отложить даже первый запуск через очередь после рендера |

В дальнейшем `job` пропускает неактивный или чистый эффект. Для `watch` после вычисления источника проверяются также `deep`, `forceTrigger` и изменение значений. У массива из нескольких источников сравниваются отдельные позиции. Активный `once` завершает наблюдение после callback.

Наблюдатели по умолчанию используют очередь компонента. Синхронный режим удобен для короткой проверки, но может показать каждое изменение в серии отдельных записей. В серверном `setup` есть дополнительные ветви, поскольку там нет обычного цикла обновления DOM.

[[pre flush vs post flush]] · [[on cleanup]] · [[deep traversal perf]] · [[recursive updates guard]]

## Ссылки на исходный код

- [`packages/reactivity/src/watch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/runtime-core/src/apiWatch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts)
- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
