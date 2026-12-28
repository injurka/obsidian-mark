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

# Как setupRenderEffect связывает компонент и очередь обновлений

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Версия исходников · [Vue 3.5.47 · renderer.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts). Примеры показывают поведение этой версии.

## Первый вызов и запланированная проверка

У компонента есть функция `componentUpdateFn`. Она выполняет первый рендер и последующие обновления. Ядро создаёт для неё один `ReactiveEffect`, но оставляет два способа его вызвать. Сокращённый фрагмент из `setupRenderEffect` показывает различие между `update` и `job`.

```ts
instance.scope.on()
const effect = (instance.effect = new ReactiveEffect(componentUpdateFn))
instance.scope.off()

const update = (instance.update = effect.run.bind(effect))
const job: SchedulerJob = (instance.job = effect.runIfDirty.bind(effect))
job.i = instance
job.id = instance.uid
effect.scheduler = () => queueJob(job)
toggleRecurse(instance, true)
update()
```

`update()` запускает эффект прямо сейчас. `job()` при обработке очереди сначала проверяет изменения версий. Ссылка на экземпляр нужна для диагностики, а `uid` — для порядка обработки. Создание эффекта внутри активной области привязывает его к остановке компонента.

## Что делает componentUpdateFn

Схема показывает от первого вызова update до повторного runIfDirty.

```mermaid
sequenceDiagram
  participant R as Рендерер
  participant E as ReactiveEffect
  participant V as Дерево VNode
  participant Q as Планировщик
  R->>E: update вызывает run
  E->>V: Первое дерево и patch от null
  Note over E: Во время рендера собраны зависимости
  E->>Q: Изменение источника вызывает scheduler
  Q->>E: job вызывает runIfDirty
  alt Изменён результат
    E->>V: Сравнить prevTree и nextTree
  else Все зависимости стабильны
    E->>E: Пропустить повторный render
  end
```

В обычной ветке первого монтирования выполняются хуки до монтирования, `renderComponentRoot` формирует `subTree`, а `patch` создаёт узлы. Хуки после монтирования откладываются через post-эффекты. При обновлении рендерер учитывает новые props и слоты от родителя, сравнивает предыдущее дерево с новым и планирует хуки обновления. Для гидратации и незавершённого асинхронного setup предусмотрены отдельные пути.

## Проверка на стабильном computed

```js
import { createApp, h, ref, computed, nextTick } from 'vue'

const root = document.createElement('div')
const total = ref(5100)
const free = computed(() => total.value >= 5000)
let renders = 0
const app = createApp({
  render() {
    renders++
    return h('span', free.value ? 'Бесплатно' : 'Платно')
  }
})
app.mount(root)
total.value = 5200
await nextTick()
console.log(renders, root.textContent)
total.value = 4800
await nextTick()
console.log(renders, root.textContent)
app.unmount()
```

Первый вывод — «1 Бесплатно». Вход изменился, результат сохранился. Второй — «2 Платно». Если добавить в шаблон саму сумму, появится ещё одна зависимость и изменение 5100 → 5200 тоже потребует рендера.

При размонтировании `scope.stop()` отключает связанные эффекты, а `SchedulerJobFlags.DISPOSED` позволяет пропустить уже ожидающее обновление.

[[05 dirty levels]] · [[job queue microtasks]] · [[unmount and teardown]]

## Ссылки на исходный код

- [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts)
- [`packages/runtime-core/src/scheduler.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/scheduler.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/effectScope.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effectScope.ts)
