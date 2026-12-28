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

# В какой момент наблюдатель видит новый DOM

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · apiWatch.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts). Примеры показывают поведение этой версии.

## Сравнение на одном компоненте

Пример рассчитан на браузер со сборкой Vue, поддерживающей DOM. Изменяем число на кнопке и в журнале сохраняем не только реактивное значение, но и текст элемента в момент вызова наблюдателя.

```js
import { ref, watch, createApp, h, nextTick } from 'vue'

const root = document.createElement('div')
const quantity = ref(1)
const log = []
const app = createApp({
  setup() {
    for (const flush of ['sync', 'pre', 'post']) {
      watch(quantity, n => {
        log.push([flush, n, root.textContent])
      }, { flush })
    }
    return () => h('button', String(quantity.value))
  }
})
app.mount(root)
quantity.value = 2
quantity.value = 3
await nextTick()
console.log(log)
app.unmount()
```

| Режим | Реактивное значение | Текст кнопки |
| --- | ---: | --- |
| `sync` | 2 | 1 |
| `sync` | 3 | 1 |
| `pre` | 3 | 1 |
| `post` | 3 | 3 |

## Где стоит граница

Схема показывает чтение DOM до и после обновления компонента.

```mermaid
sequenceDiagram
  participant A as Запись
  participant Q as Основная очередь
  participant D as DOM компонента
  participant P as Post-колбэки
  A->>A: sync для каждой записи
  A->>Q: Поставить PRE и задачу обновления
  Q->>Q: PRE читает старый текст
  Q->>D: patch меняет текст
  Q->>P: Обработать отложенные колбэки
  P->>D: Прочитать новый текст
```

В `apiWatch.ts` стандартная задача получает флаг `PRE` и при наличии владельца его `uid`. В основной очереди она стоит перед обновлением **своего** компонента. Глобальной отдельной очереди всех pre-наблюдателей здесь нет.

Если родитель передаёт новые props, дочерняя подписка может появиться в очереди прямо во время обновления. `updateComponentPreRender` обновляет props и слоты и затем вызывает `flushPreFlushCbs(instance)`. Функция выбирает подходящие задачи этого экземпляра перед его рендером. Для корневого монтирования есть отдельная обработка в `flushOnAppMount`.

## На что влияет Suspense

Для `post` вызывается `queuePostRenderEffect(job, instance && instance.suspense)`. Ожидающая граница Suspense может удержать эффект до разрешения своей ветки. В обычном случае post-колбэки обрабатываются после основной очереди. `flushPostFlushCbs` устраняет дубликаты через `Set` и сортирует по `getId`. Это не универсальная гарантия порядка «все дочерние наблюдатели раньше всех родительских».

Для измерения обновлённого элемента используй `post` или `await nextTick()` после записи. Синхронный режим требует осторожности на больших сериях изменений.

[[watch api scheduler]] · [[job queue microtasks]] · [[suspense state machine]]

## Ссылки на исходный код

- [`packages/runtime-core/src/apiWatch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts)
- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts)
- [`packages/reactivity/src/watch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts)
