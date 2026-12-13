---
type: practice
tags:
  - vue/practice
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Lab 06 — Performance Audit
> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vite 8.4 (Rolldown), `@tanstack/vue-virtual` 3.13.x, метрики — `web-vitals` (attribution-сборка). Vapor Mode в 3.6 RC в продакшене не используем.

Оптимизация начинается с числа и заканчивается числом: без baseline любой `v-memo` — это вера, а не инженерия. Лаборатория прогоняет список из 5 000 строк через профилировщик, снижает объём работы (memo), затем объём DOM (виртуализация), затем объём JS (code splitting) — и на каждом шаге фиксирует, что именно изменилось.

## Цель
- Снять baseline: время рендера списка, long tasks, число DOM-узлов, INP на клик.
- Понять, где именно тратится время: diff, layout/paint или обработчик события.
- Довести скролл 5 000 строк до 60 fps и не ухудшить LCP/CLS.

## Контекст
Таблица заказов: 5 000 строк, фильтр по статусу, чекбокс «выбрать», модалка с тяжёлым редактором (графики + richtext). Прод — mobile-first, полевая аудитория mid-tier Android. Инструменты: Performance panel с throttle CPU 6x, Vue DevTools, Lighthouse mobile, RUM через `web-vitals`.

Схема: порядок действий — от метрики к причине, а не от «модной оптимизации» к метрике.

```mermaid
flowchart TD
    A["RUM: p75 LCP, INP, CLS"] --> B{"метрика вне порога?"}
    B -- "нет" --> Z["не трогаем"]
    B -- "да" --> C["Performance: long tasks и профиль"]
    C --> D["меньше работы: v-memo, computed, key"]
    D --> E["меньше DOM: виртуализация"]
    E --> F["меньше JS: code splitting"]
    F --> G["повторный замер p75"]
```

## Шаги
### Шаг 1. Baseline
```ts
// main.ts — метки Vue в трейсе Performance (только dev)
if (import.meta.env.DEV) app.config.performance = true

// точечный замер одного обновления списка
performance.mark('list:start')
await nextTick()
performance.mark('list:end')
performance.measure('list render', 'list:start', 'list:end')
```

Запишите в таблицу: время первого рендера 5 000 строк, количество long tasks (>50 мс), DOM-узлы (`document.querySelectorAll('*').length`), INP на клик по чекбоксу. Замер без чисел «до» бессмысленен — сравнивать будет не с чем.

### Шаг 2. Меньше работы: `v-memo`
```vue
<div
  v-for="row in rows"
  :key="row.id"
  v-memo="[row.id === selectedId, row.done]"
>
  <span>{{ row.id }}</span><span>{{ row.title }}</span>
</div>
```

`v-memo` переиспользует VNode строки, если массив зависимостей не изменился, и пропускает diff. Работает только на том же элементе, что и `v-for`, и смысл имеет на больших списках (`length > 1000`) — до этого выигрыш меньше накладных расходов. Ошибка в зависимостях = залипший UI: если строка зависит от `row.title`, он должен быть в массиве зависимостей, иначе строка не обновится.

### Шаг 3. Меньше DOM: виртуализация
```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useVirtualizer } from '@tanstack/vue-virtual'

const props = defineProps<{ rows: Order[] }>()
const scrollRef = ref<HTMLElement | null>(null)

const virtualizer = useVirtualizer(computed(() => ({
  count: props.rows.length,
  getScrollElement: () => scrollRef.value,
  estimateSize: () => 44,
  overscan: 8,
  getItemKey: (index: number) => props.rows[index]?.id ?? index,
})))
</script>
```

В шаблоне — спейсер высотой `virtualizer.getTotalSize()` и `v-for` по `virtualizer.getVirtualItems()` с `transform: translateY(item.start)`. В DOM остаётся 20–40 строк вместо 5 000: исчезает не только diff, но и layout/paint по всему списку. Цена: `Ctrl+F` больше не находит невидимые строки, скринридеру нужны `aria-setsize`/`aria-posinset`, а переменная высота требует `measureElement`.

### Шаг 4. Меньше JS: code splitting
```ts
import { defineAsyncComponent } from 'vue'

const routes = [
  { path: '/orders', component: () => import('@/pages/Orders.vue') },   // свой чанк
]
const OrderEditor = defineAsyncComponent(() => import('./OrderEditor.vue')) // по клику
```

В Vite 8 object-форма `output.manualChunks` удалена, function-форма объявлена deprecated — тонкая нарезка чанков ушла в Rolldown (`output.codeSplitting`), точный ключ сверяйте с докой Rolldown. Проверяйте не конфиг, а результат: редактор не должен появляться в чанке, который грузится на первом экране.

### Шаг 5. Web Vitals
```ts
import { onCLS, onINP, onLCP } from 'web-vitals/attribution'

const report = (m: { name: string; value: number; attribution: unknown }) =>
  navigator.sendBeacon('/rum', JSON.stringify(m))
onLCP(report); onINP(report); onCLS(report)
```

Пороги: LCP ≤ 2.5 с, INP ≤ 200 мс, CLS ≤ 0.1. Lighthouse даёт лабораторные LCP/CLS и TBT — прокси INP, но не сам INP: полевое значение собирается только с реальных пользователей. Сравнивайте p75 на том же маршруте и той же аудитории до и после, а не «стало быстрее» по ощущениям.

## Чек-лист приёмки
- [ ] Baseline зафиксирован числами: рендер, long tasks, DOM-узлы, INP.
- [ ] В DOM списка ≤ 100 узлов при 5 000 строк.
- [ ] Скролл без long task > 50 мс при throttle 6x.
- [ ] `v-memo` не ломает обновления: смена `selectedId` и `done` видна сразу.
- [ ] Редактор отсутствует в стартовом чанке (проверено по `dist/assets`).
- [ ] INP p75 ≤ 200 мс; LCP и CLS не деградировали.

## Как проверить
```bash
bunx vite build && du -sh dist/assets/* | sort -h | tail -5
bunx vitest run tests/components/OrdersTable.spec.ts
```

1. Performance: запишите 5 секунд скролла и клик по чекбоксу — ищите long tasks и `Recalculate Style`/`Layout` в нижней части flame chart.
2. Lighthouse mobile: смотрите `largest-contentful-paint-element`, `render-blocking-resources`, `unused-javascript`, а не общий score.
3. Vue DevTools: включите «Highlight updates» и убедитесь, что при клике обновляется одна строка, а не весь список.

## Вопросы
### 1. Почему `key=index` ломает и `v-memo`, и виртуализацию?
<details><summary>Ответ</summary>
Индекс не идентифицирует строку: после вставки в начало все ключи сдвигаются, и Vue считает каждую строку новой — VNode переиспользовать нельзя, `v-memo` сравнивает не тот элемент. Виртуализатору `getItemKey` нужен стабильный ключ, иначе при скролле строки пересоздаются и теряют состояние (фокус, анимацию, локальный ввод). Ключ — `row.id`, а не позиция.
</details>

### 2. Когда `v-memo` помогает, а когда вредит?
<details><summary>Ответ</summary>
Помогает в больших `v-for` (>1000) и в тяжёлых поддеревьях, где изменения редки: пропускается diff и создание VNode. Вредит, когда зависимостей много и они меняются часто — сравнение массива плюс потеря переиспользования дают работу без выигрыша; и когда в зависимостях забыли поле — UI залипает. Это микрооптимизация, а не замена правильной структуре данных.
</details>

### 3. Может ли виртуализация ухудшить INP?
<details><summary>Ответ</summary>
Да. Каждое scroll-событие пересчитывает окно и позиции, а если обработчик тяжёлый или вызывает синхронный layout, кадр не успевает. Плюс виртуализация ломает `Ctrl+F` и требует аккуратной a11y. Помогают `overscan`, `contain: layout paint`, отказ от чтения геометрии в обработчике и `requestAnimationFrame`-батчинг.
</details>

### 4. Чем TBT в Lighthouse связан с INP?
<details><summary>Ответ</summary>
TBT — сумма времени, на которое long tasks блокируют main thread после FCP; INP — задержка конкретного взаимодействия. Связь прямая: чем больше main thread занят длинными задачами, тем выше шанс, что клик попадёт в занятый поток. TBT — лабораторный прокси, INP — полевая метрика; снижение TBT обычно улучшает INP, но не гарантирует его.
</details>

### 5. Что оптимизировать первым: бандл или DOM?
<details><summary>Ответ</summary>
Зависит от метрики. Плохой LCP при лёгком DOM — это сеть и рендер-блокирующий JS: code splitting, preload, SSR. Плохой INP при быстрой загрузке — длинные обработчики и большой DOM: виртуализация, разбиение работы, `shallowRef` вместо глубокой реактивности. Порядок задаёт RUM: смотрите, какая метрика вне порога, и оптимизируйте её причину.
</details>

## Связанное
- [[Vue DevTools Profiler & Web Vitals]]
- [[v-once & v-memo]]
- [[Virtual Scrolling & Large Lists]]
- [[Code Splitting & Chunking]]
- [[Lab 04 — Pinia and Async]]
