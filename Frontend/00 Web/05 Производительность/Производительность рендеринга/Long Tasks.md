# Длинные задачи

Если одна задача на главном потоке занимает больше 50 мс, её относят к длинным. Например, у задачи длительностью 120 мс блокирующая часть сверх порога составляет 70 мс. Задержка конкретного клика зависит ещё и от момента его поступления.

## Как найти источник

```js
if (globalThis.PerformanceObserver?.supportedEntryTypes
    .includes('longtask')) {
  const observer = new PerformanceObserver(list => {
    for (const task of list.getEntries()) {
      console.log(task.startTime, task.duration)
    }
  })
  observer.observe({ type: 'longtask', buffered: true })
}
```

Поддержка API ограничена. Временная отметка помогает найти задачу в [[Chrome DevTools Performance]], где уже можно разобрать стек вызовов. Отсутствие записей само по себе не доказывает плавность кадров.

## Уступить время обработчикам

```js
async function buildIndex(items, add) {
  let start = performance.now()
  for (const item of items) {
    add(item)
    if (performance.now() - start < 8) continue
    if (globalThis.scheduler?.yield) await scheduler.yield()
    else await new Promise(resolve => setTimeout(resolve, 0))
    start = performance.now()
  }
}
```

В примере 8 мс — пробный бюджет порции. Проверь его на реальном устройстве. Если один вызов `add` сам занимает 100 мс, делить придётся его или выносить вычисления в [[Web Workers]]. Простое `await Promise.resolve()` продолжает работу в микрозадаче и не гарантирует кадр.

[Разбиение длинных задач](https://web.dev/articles/optimize-long-tasks) · [[Main Thread]] · [[Core Web Vitals]]
