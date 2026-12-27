# XState

XState v5 описывает состояние через statecharts и акторы. Для процесса с одним набором состояний достаточно обычного автомата. Statechart также может содержать вложенные и параллельные состояния. Начать можно с [[Finite State Machines|модели импорта книги]] и зафиксировать ожидаемые переходы. [Stately Actors](https://stately.ai/docs/actors)

## Пример вызова, привязанного к состоянию

```ts
import { fromPromise, setup } from 'xstate'

const bookMachine = setup({
  actors: {
    loadBook: fromPromise(async ({ signal }) => {
      const response = await fetch('/api/book', { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload: unknown = await response.json()
      return payload
    }),
  },
}).createMachine({
  initial: 'idle',
  states: {
    idle: { on: { START: 'loading' } },
    loading: {
      invoke: { src: 'loadBook', onDone: 'ready', onError: 'failed' },
      on: { CANCEL: 'idle' },
    },
    failed: { on: { RETRY: 'loading' } },
    ready: { on: { CLOSE: 'idle' } },
  },
})
```

Здесь `ready` обозначает получение ответа. В прикладном коде проверь payload в акторе и передай результат перехода в context. Invoked-актор останавливается при выходе из состояния, а переданный `signal` позволяет запросу прерваться. Такой переход проверяется отдельно от Vue- или React-адаптера. [Promise actors](https://stately.ai/docs/promise-actors)

[[Finite State Machines]] · [[Runtime Validation (API контракты)]] · [[Проверка поведения по рискам]]
