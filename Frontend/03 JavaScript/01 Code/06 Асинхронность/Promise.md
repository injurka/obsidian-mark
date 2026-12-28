# Promise (Оглавление)

- ### [[Promise.all]]
- ### [[Promise.allSettled]]
- ### [[Promise.race]]
- ### [[Promise.any]]
- ### [[Promise.resolve и Promise.reject|Promise.resolve ~ reject]]

---

## Что такое Promise?

**Promise (Обещание)** — это специальный объект в JavaScript, который представляет собой результат успешного или неудачного завершения асинхронной операции.

```mermaid
stateDiagram-v2
    [*] --> Pending : Создание (new Promise)

    Pending --> Fulfilled : resolve(value)
    Pending --> Rejected : reject(error)

    Fulfilled --> [*] : .then()
    Rejected --> [*] : .catch()

    note right of Pending
      Состояние ожидания
    end note

    note left of Fulfilled
      Завершено успешно
    end note

    note right of Rejected
      Завершено с ошибкой
    end note
```

### Основные состояния:
1. **Pending (ожидание)** — начальное состояние, операция еще не завершена.
2. **Fulfilled (исполнено успешно)** — операция завершена успешно, получен результат.
3. **Rejected (исполнено с ошибкой)** — операция завершена с ошибкой (например, сеть недоступна).

*Промис, который не находится в состоянии `pending`, называется **settled** (завершенным).*

## Как выбрать способ ожидания

| Задача | Метод | Пустой вход | Ошибка одной операции |
|---|---|---|---|
| Все данные обязательны | [[Promise.all]] | Успех `[]` | Отклоняет весь результат |
| Сохранить каждый исход | [[Promise.allSettled]] | Успех `[]` | Попадает в массив |
| Достаточно одного успеха | [[Promise.any]] | `AggregateError` | Ждём остальные |
| Важен первый исход | [[Promise.race]] | Ожидание без конца | Побеждает, если пришла первой |

```js
const first = Promise.reject(new Error('основной сервер недоступен'))
const second = new Promise(resolve => setTimeout(() => resolve('резерв'), 20))
Promise.race([first, second]).catch(e => console.log(e.message))
Promise.any([first, second]).then(console.log)
```

Сначала видна ошибка основного сервера, через некоторое время — ответ резервного. Здесь обе операции запущены до вызовов комбинаторов. Для ограничения числа параллельных запросов понадобится очередь функций, которые ещё можно отложить.
