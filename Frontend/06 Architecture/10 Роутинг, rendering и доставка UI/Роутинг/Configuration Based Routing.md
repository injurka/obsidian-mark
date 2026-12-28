# Configuration Based Routing · явное дерево маршрутов

У каталога и читалки общий адрес книги, разные загрузчики и разные способы восстановления при ошибке. Явное дерево удобно, когда границы загрузки и обработки ошибок нужно видеть в одном месте.

```mermaid
flowchart TD
  B["books/:bookId · BookShell"] --> I["index · описание"]
  B --> R["read · экран чтения"]
  B --> N["notes · заметки"]
  R --> E["ReaderError · повторить"]
```

## Пример на React Router в режиме данных

```tsx
import { createBrowserRouter } from "react-router-dom";

export const router = createBrowserRouter([
  {
    id: "book",
    path: "books/:bookId",
    Component: BookShell,
    loader: loadBook,
    ErrorBoundary: BookError,
    children: [
      { index: true, Component: Description },
      { path: "read", loader: loadText, Component: Reader, ErrorBoundary: ReaderError },
      { path: "notes", lazy: () => import("./routes/notes") }
    ]
  },
  { path: "*", Component: NotFound }
]);
```

Имена компонентов и загрузчиков обозначают импорты приложения. `BookShell` выводит `<Outlet />`. При переходе на `/books/42/notes` роутер заранее знает путь и загружает реализацию заметок, экспортирующую `Component`. Ошибка `loadText` попадёт в `ReaderError`, а ошибка `loadBook` заменит оболочку книги.

## Где нужна проверка

Загрузчики совпавших маршрутов могут стартовать параллельно. Если `loadText` требует результат проверки доступа, сам сервис текста обязан проверять права. Нельзя полагаться на то, что родитель закончит первым.

Для проверки конфигурации сопоставьте адреса `/books/42`, `/books/42/read` и `/books/42/missing` с ожидаемыми ветками. У последнего должен сработать общий обработчик неизвестного пути.

[[Configuration-based Routing|Принцип конфигурации]] · [[File Based Routing]] · [[Nested Routes (Роутинг)]] · [Маршруты React Router](https://reactrouter.com/start/data/routing)
