# Data Loaders · конкурирующие переходы

Читатель открыл книгу 42, сразу перешёл к 43, а ответ для 42 пришёл позже. Если оба запроса записывают результат в один `currentBook`, заголовок и текст могут относиться к разным книгам. Вынесем загрузку в переход и свяжем запрос с его временем жизни.

```mermaid
sequenceDiagram
  participant R as Роутер
  participant L as Загрузчик
  participant A as API
  R->>L: Переход к 42
  L->>A: GET /api/books/42
  R->>L: Отмена перехода и открытие 43
  L->>A: GET /api/books/43
  A-->>L: Книга 43
  L-->>R: Подтвердить текущий переход
  Note over A: Обработка 42 на сервере могла продолжиться
```

## Загрузчик React Router

```ts
import type { LoaderFunctionArgs } from "react-router-dom";

export async function loadBook({ params, request }: LoaderFunctionArgs) {
  const id = params.bookId;
  if (!id || !/^[1-9][0-9]*$/.test(id)) {
    throw new Response("Неверный номер книги", { status: 404 });
  }
  const url = new URL("/api/books/" + id, request.url);
  const response = await fetch(url, { signal: request.signal });
  if (!response.ok) throw response;
  return response.json();
}
```

Пример рассчитан на браузерный загрузчик публичной карточки. В серверном окружении адрес внутреннего API и передача контекста запроса требуют отдельной настройки. `fetch` сам не отклоняет обещание на 404. Ошибочный ответ передаётся [[Error Routes (Роутинг)|границе маршрута]].

## Воспроизведение гонки

Задержите ответ 42 в сетевом моке, откройте 43 и завершите оба ответа. В адресе, заголовке и тексте должна остаться книга 43. Отмена предыдущего чтения не должна показывать сообщение «Сеть недоступна». Если есть прикладной кэш, проверьте, что его ключ содержит идентификатор книги.

[[Data Loaders|Основы загрузчиков]] · [[Race Conditions]] · [Сигнал отмены](https://reactrouter.com/6.30.3/route/loader) · [Конкуренция запросов](https://reactrouter.com/explanation/race-conditions)
