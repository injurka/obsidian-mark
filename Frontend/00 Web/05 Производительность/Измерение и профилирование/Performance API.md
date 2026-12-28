# Performance API

Для поиска задержки фильтра полезно отдельно измерить подготовку данных и обновление экрана. В браузере `performance.now()` даёт время в миллисекундах относительно начала временной шкалы контекста и подходит для измерения интервалов.

## Поставить собственные метки

```js
async function loadBlueCatalog() {
  const start = performance.now()
  const response = await fetch('/api/catalog?color=blue')
  if (!response.ok) throw new Error(String(response.status))
  const data = await response.json()
  performance.measure('catalog:data-ready', { start })
  return data
}
```

Замер включает ожидание ответа, чтение тела и разбор JSON. Он заканчивается до изменения DOM. В списке `performance.getEntriesByName('catalog:data-ready')` у каждой записи будет поле `duration`. Для именованных границ этапов можно применять `performance.mark()`.

## Наблюдать новые измерения

```js
const observer = new PerformanceObserver(list => {
  for (const entry of list.getEntries()) {
    console.log(entry.name, Math.round(entry.duration), 'мс')
  }
})
observer.observe({ type: 'measure', buffered: true })
```

По завершении наблюдения вызови `observer.disconnect()`. В долгоживущем приложении удаляй обработанные собственные метки и замеры.

Записи `navigation` описывают загрузку документа, `resource` — отдельных ресурсов. Детали таймингов другого origin могут быть ограничены. Для LCP, INP и CLS учитываются отдельные правила агрегации и жизненного цикла страницы, см. [[Core Web Vitals]].

[MDN о Performance API](https://developer.mozilla.org/en-US/docs/Web/API/Performance_API) · [[Chrome DevTools Performance]]
