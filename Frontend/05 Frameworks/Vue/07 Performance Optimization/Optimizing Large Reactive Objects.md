---
type: note
tags:
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Optimizing Large Reactive Objects

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable). В 3.5 реактивность потребляет примерно на 56% меньше памяти и до 10× быстрее на больших массивах; Vue 3.6 RC переводит ядро на alien-signals, но это пока не production.

`reactive()` делает объект глубоко реактивным: вложенные объекты оборачиваются в Proxy при доступе, а каждое чтение свойства проходит через trap и участвует в трекинге зависимостей. Для конфига на 20 полей это незаметно. Для ответа API на 10 МБ, который рендерится целиком, — это десятки тысяч перехватов на каждый рендер, лишние карты зависимостей и рост памяти. Лечится не «оптимизацией Vue», а выбором правильного уровня реактивности.

## reactive, shallowReactive, shallowRef, markRaw

| API | Глубина | Что триггерит обновление | Когда использовать |
|---|---|---|---|
| `reactive(obj)` | Глубокая (лениво, при доступе) | Любая мутация любого вложенного свойства | Небольшое изменяемое состояние |
| `ref(obj)` | Глубокая для объектов | `.value = ...` и мутации внутри | То же, но с заменой корня |
| `shallowReactive(obj)` | Только корень | Мутация свойства корня | Плоский стейт, вложенные данные иммутабельны |
| `shallowRef(obj)` | Только `.value` | Замена `.value` | Большие массивы/ответы API, внешние инстансы |
| `markRaw(obj)` | Не проксируется никогда | Ничего | Chart.js, редакторы, карты, классы, огромные константы |
| `toRaw(proxy)` | Снимает прокси | — | Передать данные в стороннюю библиотеку без Proxy |

> [!warning] `ref` от объекта — это не «мелкий» ref. Внутри он вызывает `reactive()` и делает объект глубоким. Для тяжёлых данных нужен именно `shallowRef`.

Схема: выбор уровня реактивности под форму данных — от `reactive` для мелкого состояния до `markRaw` для внешних инстансов.

```mermaid
flowchart TD
  A["ответ API, кэш,<br/>внешняя библиотека"] --> B["внешний инстанс?"]
  B -->|"да"| C["markRaw:<br/>не проксируется"]
  B -->|"нет"| D["данных<br/>больше 1 МБ?"]
  D -->|"да"| E["shallowRef:<br/>замена корня"]
  D -->|"нет"| F["UI меняет<br/>поля точечно?"]
  F -->|"да"| G["reactive:<br/>глубокая"]
  F -->|"нет"| H["shallowReactive:<br/>корень"]
  C --> I["toRaw<br/>в библиотеку"]
  E --> J["источник в Map<br/>вне Vue"]
  J --> K["виртуализация:<br/>страница"]
  G --> L["замер памяти:<br/>heap snapshot"]
  H --> L
  I --> L
  K --> L
```

## shallowRef: замена корня вместо мутации

```ts
import { shallowRef } from 'vue'

interface Row {
  id: number
  title: string
  meta: Record<string, unknown>
}

const rows = shallowRef<Row[]>([])

// ❌ не вызовет обновление
rows.value.push({ id: 1, title: 'Новая', meta: {} })

// ✅ вызовет: заменяем корень
rows.value = [...rows.value, { id: 1, title: 'Новая', meta: {} }]

// ❌ не вызовет
rows.value[0].title = 'Изменено'

// ✅ вызовет
rows.value = rows.value.map((row, i) =>
  i === 0 ? { ...row, title: 'Изменено' } : row
)
```

Цена — иммутабельный стиль: каждое изменение создаёт новый массив. Для страницы на 100 строк это дешевле, чем проксировать 100 000 вложенных полей. Для частых точечных правок лучше `reactive` на маленьком рабочем наборе, а не на всём источнике.

`shallowReactive` полезен для плоских форм и настроек:

```ts
import { shallowReactive } from 'vue'

const filters = shallowReactive({
  query: '',
  status: 'all' as 'all' | 'new' | 'done',
  // вложенный объект НЕ будет реактивным
  range: { from: null as Date | null, to: null as Date | null },
})
```

Если `range` должен обновляться, замени его целиком: `filters.range = { from: null, to: null }`.

## markRaw: вывести объект из реактивности навсегда

```ts
import { markRaw, reactive, ref } from 'vue'
import { Chart } from 'chart.js'

const canvas = ref<HTMLCanvasElement | null>(null)
const state = reactive({
  chart: null as Chart | null,
})

function mountChart() {
  if (!canvas.value) return
  // Chart не должен попадать в глубокий Proxy
  state.chart = markRaw(new Chart(canvas.value, {
    type: 'line',
    data: { datasets: [] },
  }))
}
```

Без `markRaw` Chart.js попадёт в реактивный граф, и Vue начнёт проксировать его внутренние структуры: сотни объектов, циклические ссылки, методы, привязанные к `this`. Это не только медленно, но и ломает библиотеку.

`markRaw` помечает сам объект. Если позже достать вложенный объект и положить его в `reactive` отдельно, он уже не будет защищён.

## Иммутабельные структуры и структурное разделение

Если данные приходят снапшотом, не проксируй их целиком. Держи сырой источник вне реактивности, а в реактивность выноси только то, что влияет на UI:

```ts
// data/report.ts — модульный кэш, не реактивный
const cache = new Map<string, Report>()

export async function getReport(id: string): Promise<Report> {
  const cached = cache.get(id)
  if (cached) return cached
  const report = await fetch(`/api/reports/${id}`).then(r => r.json() as Promise<Report>)
  cache.set(id, report)
  return report
}
```

```ts
// components/ReportView.vue
import { computed, shallowRef, onMounted } from 'vue'
import { getReport, type Report } from '@/data/report'

const report = shallowRef<Report | null>(null)
const page = shallowRef(0)
const pageSize = 50

onMounted(async () => {
  report.value = await getReport('annual')
})

// реактивен только номер страницы; строки не проксируются
const visibleRows = computed(() => {
  const all = report.value?.rows ?? []
  return all.slice(page.value * pageSize, (page.value + 1) * pageSize)
})
```

Здесь `visibleRows` возвращает новый массив на каждый пересчёт — это нормально, если передавать его в `v-for` внутри того же компонента. Если передаёшь его как prop в дочерний список, стабилизируй ссылку или передавай `page` и `report` (см. [[Props Stability & Component Updates]]).

## Ленивая реактивность

Не обязательно делать реактивным всё, что пришло с сервера. Разделяй слои:

1. **Сырые данные** — обычные объекты/массивы, кэш, IndexedDB, `Map`.
2. **Реактивный указатель** — `shallowRef` на текущий снапшот/страницу.
3. **Производные значения** — `computed`, которые читают только нужные поля.

```ts
const raw = await res.json() as Row[]
const rows = shallowRef(raw.map(pickVisibleFields))
```

`pickVisibleFields` уменьшает объект до полей, которые реально нужны шаблону. Это не только про реактивность: меньше данных — меньше памяти и быстрее сериализация в SSR.

> [!tip] Если библиотека принимает объект и мутирует его внутри, передавай `toRaw(value)`. Иначе она будет писать в Proxy, а Vue — планировать обновления на каждую внутреннюю мутацию.

## Виртуализация данных

Виртуализация бывает двух видов, и путать их нельзя:

| Вид | Что делает | Инструмент |
|---|---|---|
| Виртуализация рендера | Рисует только видимые строки, данные все в памяти | [[Virtual Scrolling & Large Lists]] |
| Виртуализация данных | Держит в памяти только страницу/окно, остальное на сервере | Пагинация, cursor, LRU-кэш |

Для 10 МБ ответа нужна вторая. Первая лишь сократит число DOM-узлов, но массив на 200 000 объектов всё равно останется в куче и будет проксироваться при чтении.

```ts
// ❌ весь отчёт в реактивности
const report = reactive(await res.json())

// ✅ страница в реактивности, полный отчёт — вне Vue
const page = shallowRef<Row[]>([])
async function loadPage(n: number) {
  page.value = await fetchPage(n)   // сервер отдаёт только 50 строк
}
```

LRU-кэш страниц держи в обычном `Map`, а не в `reactive`: `Map` внутри Proxy оборачивается collection-прокси, появляются лишние зависимости и неожиданное поведение при итерации. Для кэшей это не нужно.

## Замер памяти

Порядок действий в Chrome DevTools:

1. **Memory → Heap snapshot** до и после сценария. Сравни `Retained Size` массивов и объектов-данных, а не только общий размер кучи.
2. **Allocation instrumentation on timeline** — покажет, где именно аллоцируются объекты при скролле/переключении.
3. **Performance monitor** — JS heap size, nodes, listeners. Рост nodes после ухода со страницы — признак утечки.

Точный замер доступен в изолированном контексте:

```ts
async function measureMemory() {
  const perf = performance as Performance & { measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }> }
  if (!perf.measureUserAgentSpecificMemory) return null
  const { bytes } = await perf.measureUserAgentSpecificMemory()
  return bytes / 1024 / 1024
}
```

`measureUserAgentSpecificMemory()` требует cross-origin isolation (COOP/COEP). В обычной вкладке ориентируйся на heap snapshot и `performance.memory` (нестандартный API Chromium).

## Антипаттерн: реактивный ответ API на 10 МБ

```ts
// ❌ глубокий Proxy на весь ответ
const report = reactive(await fetch('/api/report').then(r => r.json()))

// шаблон читает report.rows[0].metrics.byDay[0].value — каждый get через trap
```

Что происходит:

- каждый рендер обходит десятки тысяч свойств, и каждое чтение регистрирует зависимость;
- на каждое вложенное свойство создаются записи в картах зависимостей;
- любая мутация в глубине триггерит эффекты, даже если UI её не показывает;
- объект нельзя передать в Web Worker или `structuredClone` без `toRaw`: Proxy не клонируется.

```ts
// ✅ сырые данные + shallowRef + страница
const raw = await fetch('/api/report').then(r => r.json() as Promise<Report>)
const report = shallowRef(raw)
const pageIndex = ref(0)

const rows = computed(() => {
  const all = report.value?.rows ?? []
  const start = pageIndex.value * 50
  return all.slice(start, start + 50)
})

function updateTitle(id: number, title: string) {
  if (!report.value) return
  // меняем корень иммутабельно, если нужно обновить UI
  report.value = {
    ...report.value,
    rows: report.value.rows.map(row => row.id === id ? { ...row, title } : row),
  }
}
```

Если обновления точечные и частые, выгоднее держать в `reactive` только видимую страницу, а не весь отчёт.

## Чек-лист

- [ ] Понятно, какие данные реактивны, а какие — сырой кэш.
- [ ] Ответы API больше ~1 МБ не попадают в глубокий `reactive`.
- [ ] Тяжёлые неизменяемые массивы лежат в `shallowRef` и заменяются корнем.
- [ ] Внешние инстансы (чарты, карты, редакторы) обёрнуты в `markRaw`.
- [ ] В шаблон передаются только нужные поля, а не целые сущности.
- [ ] Есть пагинация/окно данных, а не «загрузить всё».
- [ ] Память проверена heap snapshot до/после сценария.

## Связанное

- [[reactive & shallowReactive]]
- [[ref & shallowRef]]
- [[markRaw]]
- [[Props Stability & Component Updates]]
- [[Virtual Scrolling & Large Lists]]
