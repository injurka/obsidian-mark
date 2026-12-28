## Observer — Наблюдатель

**Observer** создаёт зависимость «один ко многим»: когда состояние одного объекта меняется, все подписчики получают уведомление.

Примеры:

- обработчики DOM-событий;
- Redux store;
- Vue watchers;
- RxJS;
- подписка на WebSocket;
- обновление UI после изменения данных.

### Простой EventEmitter

```ts
type Listener<T> = (data: T) => void;

class EventEmitter<T> {
  private listeners = new Set<Listener<T>>();

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(data: T): void {
    this.listeners.forEach((listener) => listener(data));
  }
}
```

Использование:

```ts
const userUpdated = new EventEmitter<{ id: string; name: string }>();

const unsubscribe = userUpdated.subscribe((user) => {
  console.log("User updated:", user.name);
});

userUpdated.emit({
  id: "1",
  name: "Анна",
});

// User updated: Анна

unsubscribe();
```

### Диаграмма Observer

```mermaid
flowchart LR
    Subject[Publisher / Subject]
    Observer1[Observer A]
    Observer2[Observer B]
    Observer3[Observer C]

    Subject -->|notify| Observer1
    Subject -->|notify| Observer2
    Subject -->|notify| Observer3
```

## Когда уведомления начинают дублироваться

Подписчик карточки создаётся при каждом открытии боковой панели. Если закрытие панели только скрывает DOM, предыдущая функция может оставаться в `listeners`. После трёх открытий один вызов `emit` обновит интерфейс трижды. Сохраните возвращённую функцию `unsubscribe` рядом с кодом регистрации и вызывайте её при завершении работы панели.

В приведённой реализации `Set` объединяет одинаковую ссылку на функцию. Каждый новый вызов со стрелочной функцией создаёт другую ссылку. Обработчики выполняются синхронно, и исключение прервёт дальнейший обход. Выберите политику ошибок до применения схемы для независимых модулей.

[[Pub Sub]] · [[Утечки памяти]]
