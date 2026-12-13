---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vitest

Vitest — тест-раннер на Vite: берёт тот же конфиг, алиасы и конвейер трансформации, поэтому `.vue` и `<script setup>` работают в тестах без Babel. API совместим с Jest, но моки и окружение устроены иначе.

> [!info] Актуально на декабрь 2026: Vitest 5.1.2. Требует Vite ≥ 6.4 и Node ≥ 22.12; на старых версиях не поддерживается и падает неочевидно.

## Установка

```bash
npm i -D vitest @vitest/coverage-v8 jsdom @vue/test-utils
```

`jsdom` (31.x) или `happy-dom` (21.x) дают DOM в Node: happy-dom быстрее, jsdom точнее в редких API. `@vitest/coverage-v8` — дефолтный провайдер покрытия.

## Конфиг

```ts
// vitest.config.ts
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom', // по умолчанию 'node'
    globals: true, // describe/it/expect без импортов
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.{test,spec}.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, branches: 75, functions: 80 },
    },
  },
})
```

`environment` принимает `node`, `jsdom`, `happy-dom`, `edge-runtime` и переопределяется докблоком `// @vitest-environment happy-dom` в файле. `globals: false` по умолчанию. `setupFiles` выполняется в каждом воркере перед тестовым файлом — там держат полифилы, которых нет в jsdom (`matchMedia`, `ResizeObserver`, `IntersectionObserver`).

Схема: путь теста в Vitest — от файла через Vite и выбранное окружение до отчёта.

```mermaid
flowchart TD
  Test["Тест-файл: *.test.ts или *.spec.ts"] --> Project["Проект: include, environment и setupFiles"]
  Project --> Transform["Трансформация через Vite: .vue и script setup"]
  Transform --> Env["environment: node, jsdom или happy-dom"]
  Env --> Setup["setupFiles: полифилы и config.global"]
  Setup --> Runner["Воркер Vitest: describe, it, expect"]
  Runner --> Report["Отчёт, coverage и код возврата"]
```

## vi.fn, vi.spyOn, vi.mock

| Инструмент | Что делает | Когда брать |
|---|---|---|
| `vi.fn()` | мок-функция с `mock.calls` | колбэки, инъекция зависимости |
| `vi.spyOn(obj, 'm')` | оборачивает метод, сохраняя реализацию | проверить вызов без подмены модуля |
| `vi.mock('./api')` | подменяет модуль, вызов хойстится | граница с сетью или пакетом |
| `vi.mocked(fn)` | типизированный доступ к моку | TypeScript без `as any` |

```ts
import { expect, test, vi } from 'vitest'
import { fetchUser } from './api'
import { loadProfile } from './profile'

vi.mock('./api', () => ({ fetchUser: vi.fn() }))
const mockedFetchUser = vi.mocked(fetchUser)

test('loadProfile проксирует данные пользователя', async () => {
  mockedFetchUser.mockResolvedValue({ id: 1, name: 'Аня' })

  await expect(loadProfile(1)).resolves.toEqual({ id: 1, name: 'Аня' })
  expect(mockedFetchUser).toHaveBeenCalledWith(1)
})
```

`vi.spyOn` без `mockImplementation` оставляет настоящую реализацию — удобно, когда нужен только факт вызова.

## vi.hoisted и правило верхнего уровня

`vi.mock`, `vi.unmock` и `vi.hoisted` поднимаются в начало файла и выполняются до импортов. Ссылаться в фабрике на переменные модуля нельзя — их ещё нет; значения создают через `vi.hoisted`:

```ts
import { vi } from 'vitest'

const { track } = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('./analytics', () => ({ track }))

track.mockReturnValue(undefined) // доступно и в фабрике, и в тестах
```

> [!warning] Vitest 5: вызов внутри функции, блока или `describe`/`test` теперь **бросает ошибку**, а не печатает предупреждение — раньше он молча не выполнялся там, где написан.

```ts
describe('cart', () => {
  vi.mock('./api') // ❌ Error: call was defined outside of the module's top level scope
})

vi.mock('./api') // ✅ только верхний уровень файла
describe('cart', () => {})
```

## Фейковые таймеры

```ts
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useDebounce } from './useDebounce'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('дебаунс вызывает колбэк один раз', () => {
  const spy = vi.fn()
  const { run } = useDebounce(spy, 300)
  run()
  run()

  vi.advanceTimersByTime(299)
  expect(spy).not.toHaveBeenCalled()

  vi.advanceTimersByTime(1)
  expect(spy).toHaveBeenCalledTimes(1)
})
```

- `vi.advanceTimersByTimeAsync(ms)` — если внутри таймера есть `await`: синхронный вариант не дождётся микрозадач.
- `vi.useFakeTimers()` подменяет и `Date`; `vi.setSystemTime()` фиксирует «сейчас». В VTU монтируйте компонент **после** `setSystemTime`.
- `vi.useFakeTimers({ shouldAdvanceTime: true })` оставляет время управляемым, но идущим — для кода с `requestAnimationFrame`.

## Покрытие

`provider: 'v8'` — дефолт; `'istanbul'` точнее в ветвлениях и понимает `ignore`-комментарии, но медленнее. Порог по `lines`, `statements`, `functions`, `branches` валит прогон при недоборе.

```bash
npx vitest run --coverage
npx vitest run --coverage.reporter=html --coverage.reportsDirectory=coverage
```

Порог по всему репозиторию быстро становится «зелёной цифрой»; полезнее diff coverage по изменённым строкам в PR.

## Проекты вместо workspace

`test.workspace` устарел с 3.2, его заменяет `test.projects`. Каждый проект получает своё окружение и `include`, наследуя корневой конфиг (`extends` по умолчанию `true`).

```ts
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', environment: 'node', include: ['src/**/*.unit.test.ts'] } },
      {
        test: {
          name: 'component',
          environment: 'jsdom',
          include: ['src/**/*.spec.ts'],
          setupFiles: ['./tests/setup.ts'],
        },
      },
    ],
  },
})
```

Запуск: `vitest run --project=component`, исключение — `--project='!unit'`.

## `vitest list`

С версии 5 команда парсит файлы статически, а не запускает их; прежнее поведение — `--no-static-parse`.

```bash
vitest list
vitest list src/components/**/*.spec.ts -t="submit"
vitest list --json=./tests.json
```

Удобно проверить, что `include`/`exclude` не съели половину тестов.

## Пример: тест композабла

```ts
// src/composables/useCounter.ts
import { computed, readonly, ref } from 'vue'

export function useCounter(initial = 0) {
  const count = ref(initial)
  const isPositive = computed(() => count.value > 0)

  function inc(step = 1) {
    count.value += step
  }
  function reset() {
    count.value = initial
  }

  return { count: readonly(count), isPositive, inc, reset }
}
```

```ts
// src/composables/useCounter.test.ts
import { expect, test } from 'vitest'
import { useCounter } from './useCounter'

test('инкремент и сброс меняют count и isPositive', () => {
  const { count, isPositive, inc, reset } = useCounter(0)
  expect(isPositive.value).toBe(false)

  inc(5)
  expect(count.value).toBe(5)
  expect(isPositive.value).toBe(true)

  reset()
  expect(count.value).toBe(0)
})
```

> [!tip] Если jsdom врёт (layout, `IntersectionObserver`, реальный ввод), включите браузерный режим: `browser.enabled`, провайдер `@vitest/browser-playwright` и `instances: [{ browser: 'chromium' }]`.

## Практика

**Упражнение.** Починить «мёртвый» мок и разделить прогон на два проекта — 25–35 минут.

Контекст: тест дебаунса идёт на реальных таймерах и занимает секунды, а после обновления до Vitest 5 один спек падает с `Error: call was defined outside of the module's top level scope`.

- Шаги:
  1. Запустить `npx vitest run`, найти спек с `vi.mock` внутри `describe` или `test` и перенести вызов на верхний уровень файла; переменную мока создать через `vi.hoisted`.
  2. Перевести тест дебаунса на `vi.useFakeTimers()`: `advanceTimersByTime(299)` — вызова нет, ещё `1` мс — ровно один; если колбэк асинхронный, взять `advanceTimersByTimeAsync`.
  3. Описать `test.projects`: `unit` с `environment: 'node'` и `component` с `jsdom`, `setupFiles` и `include: ['src/**/*.spec.ts']`; запустить `npx vitest run --project=component`.
  4. Выставить `coverage.thresholds` и убедиться, что прогон падает, когда порог недобран (временно удалить одну ветку).
- Критерий готовности:
  - [ ] `npx vitest run` зелёный, в выводе нет ошибки про `vi.mock` вне top-level.
  - [ ] Файл с дебаунсом проходит быстрее 100 мс: реальных `setTimeout` в тесте нет.
  - [ ] `npx vitest run --project=unit` не поднимает jsdom, а component-проект монтирует `.vue`.

**Вопросы для самопроверки.**

1. **Базовый.** Почему `vi.mock` внутри `describe` в Vitest 5 — ошибка, а не предупреждение?
   <details><summary>Ответ</summary>

   Вызов поднимается в начало модуля, поэтому внутри функции он физически не может выполниться там, где написан. Раньше он молча не срабатывал и тест «зеленел» с настоящим модулем; в пятой версии это стало явной ошибкой, чтобы ложноположительный результат не проходил в CI.
   </details>

2. **Средний.** Зачем `vi.hoisted`, если переменную можно объявить перед `vi.mock`?
   <details><summary>Ответ</summary>

   `vi.mock` поднимается выше импортов и объявлений, поэтому обычная `const` в фабрике ещё не инициализирована — будет `ReferenceError` из временной зоны. `vi.hoisted` выполняет код до всех импортов и возвращает готовое значение, которое доступно и фабрике, и тестам.
   </details>

3. **Сложный.** Когда `vi.advanceTimersByTime` недостаточно и нужен async-вариант?
   <details><summary>Ответ</summary>

   Когда внутри таймера есть `await`: синхронный вызов прокручивает время, но не дожидается микрозадач, и ассершен срабатывает раньше продолжения промиса. `advanceTimersByTimeAsync` прокручивает таймеры и между шагами вычищает очередь микрозадач, поэтому проверка после него видит результат.
   </details>

## Связанное

- [[Testing Strategy]]
- [[Vue Test Utils (VTU)]]
- [[Testing Composables]]
- [[Mocking API (MSW)]]
- [[Vite & Rolldown]]
