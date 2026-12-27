# Конечный автомат в интерфейсе

Конечный автомат задаёт допустимые состояния и переходы по событиям. Данные, например ID попытки и причина ошибки, хранятся рядом с состоянием. Эффекты можно привязать к переходам или времени жизни состояния.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Uploading: START
    Uploading --> Parsing: UPLOADED текущей попытки
    Parsing --> Ready: PARSED текущей попытки
    Uploading --> Failed: ERROR
    Parsing --> Failed: ERROR
    Uploading --> Idle: CANCEL
    Parsing --> Idle: CANCEL
    Failed --> Uploading: RETRY с новым ID
    Ready --> Idle: CLOSE
```

Для импорта книги TypeScript discriminated union ограничит форму каждого состояния. Например, `failed` хранит ошибку и идентификатор попытки, а `ready` — ID книги. Функция перехода проверит событие и ID запустившейся операции. При отмене попытайся прервать запрос и игнорируй его поздний результат по ID. Вызванное серверное действие может успеть выполниться к моменту отмены. [AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal)

Для простого диалога хватит локального состояния. При вложенных режимах, нескольких параллельных процессах и отменяемых эффектах пригодятся statecharts и акторы XState. [Stately Actors](https://stately.ai/docs/actors)

> [!question] Практика
> Запусти попытку A, отмени её, запусти B и доставь успешный результат A. Состояние B должно сохраниться. Укажи, какая часть проверяет актуальность события, а какая прерывает работу.

[[XState]] · [[Discriminated Unions (Architecture)|Discriminated Unions]] · [[Проверка поведения по рискам]]
