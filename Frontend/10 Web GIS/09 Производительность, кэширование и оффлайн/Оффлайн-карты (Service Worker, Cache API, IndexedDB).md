# Офлайн-карты с Service Worker, Cache API и IndexedDB

Пользователь открыл карту у вокзала, приблизил её до улиц и потерял связь. В HTTP-кэше могли остаться несколько просмотренных фрагментов. Для поездки нужна другая гарантия — известная область, диапазон масштабов и подтверждение, что пакет действительно доступен без сети.

> [!warning] Откуда можно брать тайлы
> Публичный растровый сервис `tile.openstreetmap.org` запрещает массовую загрузку, предварительную выборку и офлайн-пакеты. У `vector.openstreetmap.org` своя политика, которая также запрещает предварительное массовое скачивание. Открытая лицензия данных OSM и условия работы конкретного сервера регулируют разные вопросы. Для офлайн-режима используй собственную нарезку из разрешённых данных или поставщика, который явно разрешает хранить пакеты. Сохрани требуемую атрибуцию и без сети.

[Правила растрового сервиса OSMF](https://operations.osmfoundation.org/policies/tiles/) · [Правила векторного сервиса OSMF](https://operations.osmfoundation.org/policies/vector/)

## Что входит в пакет

В примере используются собственные неизменяемые векторные тайлы по пути `/offline/v3/tiles/{z}/{x}/{y}.pbf` на том же origin. Адрес `v3` означает одну версию данных. Этот публичный маршрут возвращает только полные ответы с согласованным MIME-типом и не зависит от пользователя.

| Ресурс | Где хранить | Что проверить |
| --- | --- | --- |
| HTML, JS и CSS приложения | Кэш оболочки, отдельный от карты | Запускается ли приложение при полном обновлении вкладки без сети |
| Стиль, TileJSON, спрайты и глифы | Версионные записи Cache API | Есть ли подписи на нужных языках и иконки при выбранной теме |
| Тела ответов тайлов | Cache API | Совпадают ли адрес и имя кэша у загрузчика и Service Worker |
| Область, масштабы, версия и прогресс | IndexedDB | Можно ли продолжить прерванную загрузку и проверить состав |
| Изменения пользователя | Отдельная очередь IndexedDB | Не удалятся ли несохранённые отметки при очистке подложки |

У слоя с подписями может отсутствовать только один диапазон глифов. Поэтому проверка «пять тайлов открылись» недостаточна. Проверь также [[Палитры, типографика, Text Halo и адаптивные фильтры по зумам|надписи и шрифты]].

## Сколько места потребует регион

Для включительных диапазонов столбцов и строк число тайлов на уровне равно `(xMax - xMin + 1) * (yMax - yMin + 1)`. Для двух столбцов и двух строк на z=14 это четыре тайла. Их прямые потомки на z=15 добавят ещё шестнадцать. При средней передаче 30 КиБ оценка составит 600 КиБ без дополнительных ресурсов и накладных расходов хранилища.

Суммируй оценки по уровням с учётом `maxzoom` источника. Для BBox через антимеридиан разбей диапазон на две части. На точной границе важно согласовать включение крайнего тайла, иначе можно получить лишний ряд. Детали — [[Тайловая сетка (XYZ, TMS, Quadkeys) и понятие Zoom Levels]].

### Что означает отказ persist

`navigator.storage.estimate()` даёт приблизительные сведения о занятом месте и квоте origin. Браузер может округлять числа. Доступный объём способен измениться ещё до первой записи. Вызов `persist()` из окна страницы запрашивает устойчивое хранение и может вернуть `false` или завершиться исключением. Его логично связать с явным действием «Сохранить район».

```ts
async function storagePlan() {
  const storage = navigator.storage
  if (!storage) return { persistent: false, available: null }

  let persistent = false
  let available: number | null = null
  try {
    persistent = (await storage.persisted?.()) === true
    if (!persistent) persistent = (await storage.persist?.()) === true
  } catch {
    // Разрешение получить не удалось. Оценку всё ещё можно запросить.
  }

  try {
    const { quota, usage } = await storage.estimate()
    if (quota !== undefined && usage !== undefined) {
      available = Math.max(0, quota - usage)
    }
  } catch {
    // Неизвестный остаток нельзя считать нулём или бесконечностью.
  }
  return { persistent, available }
}
```

При `persistent: false` запись всё ещё может работать. Предупреди, что браузер сможет вытеснить данные, и предложи уменьшить регион. Значение `true` не резервирует дисковое пространство и не защищает от ручной очистки пользователем. При каждом открытии сверяй доступность пакета.

[MDN о persist](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist) · [Квоты и вытеснение данных](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

## Загрузчик для собственного источника

Для небольшого региона сервер подготовил список уникальных путей в манифесте. Клиент проверяет область URL, последовательно сохраняет ответы и увеличивает счётчик только после успешной записи. Последовательность упрощает отмену и обработку исчерпанной квоты. Важнее корректный прогресс, чем максимальное число параллельных запросов.

```ts
async function saveTiles(
  paths: readonly string[],
  signal: AbortSignal,
  onProgress: (saved: number, total: number) => void
) {
  const unique = [...new Set(paths)]
  const allowed = /^\/offline\/v3\/tiles\/\d+\/\d+\/\d+\.pbf$/
  if (!unique.length || unique.some(path => !allowed.test(path))) {
    throw new Error('Проверьте манифест региона')
  }

  const cache = await caches.open('offline-tiles-v3')
  let saved = 0
  for (const path of unique) {
    signal.throwIfAborted()
    if (!(await cache.match(path))) {
      const response = await fetch(path, {
        credentials: 'omit', redirect: 'error', signal
      })
      const type = response.headers.get('Content-Type')?.split(';')[0].trim()
      if (response.status !== 200 || type !== 'application/vnd.mapbox-vector-tile') {
        throw new Error('Вместо тайла получен другой ответ')
      }
      try {
        await cache.put(path, response)
      } catch (error) {
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
          return { state: 'quota', saved, total: unique.length }
        }
        throw error
      }
    }
    onProgress(++saved, unique.length)
  }
  return { state: 'tiles-saved', saved, total: unique.length }
}
```

Путь `/offline/v3/tiles/14/9000/6199.pbf` подходит. Повторный запуск пропустит уже записанные ответы. При `quota` останови загрузку, сохрани неполный статус в интерфейсе и предложи удалить ненужный район. Если удалять приходится записи общего кэша, сначала проверь, какие из них нужны другим пакетам.

Внешний обработчик должен отдельно показать отмену, сетевой сбой и недоступность самого Cache API. После `tiles-saved` ещё требуется проверить оболочку и все зависимости стиля. Только после проверки всего манифеста переводи регион в состояние «Готов». Запись в Cache API и изменение IndexedDB не образуют общей транзакции.

## Как движок получает сохранённый тайл

```mermaid
sequenceDiagram
    participant M as Карта
    participant S as Service Worker
    participant C as Cache API
    participant N as Собственный сервер
    M->>S: GET /offline/v3/tiles/14/9000/6199.pbf
    S->>C: Поиск в offline-tiles-v3
    alt Есть копия
        C-->>S: Ответ с телом тайла
        S-->>M: 200
    else Копии нет
        S->>N: Запрос по сети
        alt Сеть доступна
            N-->>S: Ответ сервера
            S-->>M: Исходный ответ
        else Нет связи
            S-->>M: 503, фрагмент недоступен
        end
    end
```

Следующий фрагмент относится к уже зарегистрированному Service Worker, контролирующему страницу. Он читает тот же кэш, а добавление тайлов оставляет загрузчику. Если пользователь просто просматривает соседний город, скачанный пакет от этого не разрастается.

```js
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.headers.has('Range') || request.headers.has('Authorization')) return
  if (url.search || !/^\/offline\/v3\/tiles\/\d+\/\d+\/\d+\.pbf$/.test(url.pathname)) return

  event.respondWith((async () => {
    try {
      const cache = await caches.open('offline-tiles-v3')
      const cached = await cache.match(request)
      if (cached) return cached
    } catch {
      // Ошибка хранилища не должна блокировать сетевую карту.
    }
    try {
      return await fetch(request)
    } catch (error) {
      if (request.signal.aborted) throw error
      return new Response(null, {
        status: 503, headers: { 'Cache-Control': 'no-store' }
      })
    }
  })())
})
```

`204` не содержит изображения и может быть истолкован как пустой тайл. При недоступности фрагмента лучше сохранить различие между «здесь нет объектов» и «этот район не скачан». Для пользователя выведи границы сохранённого района и пояснение при выходе за них.

### Почему PMTiles требует отдельной стратегии

В [[Современный Serverless стек (PMTiles + HTTP Range Requests + Cloudflare R2)|PMTiles]] разные фрагменты запрашиваются по одному и тому же URL с разными `Range`. Ответ `206 Partial Content` не принимается методом `Cache.put`. Сохраняй разрешённый полный архив либо проектируй отдельное хранение диапазонов с версией файла и проверкой границ. Этот обработчик пропускает подобные запросы.

## Проверка перед поездкой

1. Смоделируй отказ `persist()` и загрузку небольшого района. На экране должно остаться предупреждение об устойчивости хранения.
2. Прерви сохранение посередине, затем возобнови. Счётчик учитывает существующие тайлы и не удваивает повторы.
3. Проверь исчерпание квоты и ошибку ответа. Ни одна из них не должна давать статус «Готов».
4. Отключи сеть и открой приложение заново. Сверь область, крайние масштабы, обе темы, глифы, подписи и атрибуцию.
5. Удали одну запись из хранилища и проверь, что приложение предложит восстановить неполный пакет.

[[Web GIS MOC]] · [[Offline-first]] · [[Cache Storage API]] · [[Оптимизация сетевых запросов тайлов и префетчинг]] · [Спецификация Cache.put](https://www.w3.org/TR/service-workers/#cache-put)
