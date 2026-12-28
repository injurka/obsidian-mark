# Route Level Code Splitting · отделить читалку от каталога

Для списка книг нужны поиск и обложки. Модуль разбора текста и выделения цитат нужен при чтении. Если вынести его в отдельный файл, возникает второй вопрос — когда начнётся загрузка данных книги.

```mermaid
sequenceDiagram
  participant R as Роутер
  participant S as Хостинг
  participant A as API
  R->>R: Совпал путь books/:bookId/read
  par Реализация экрана
    R->>S: Запрос модуля reader
    S-->>R: Component
  and Данные
    R->>A: Запрос текста книги
    A-->>R: Данные
  end
  R->>R: Показать экран
```

## Оставить небольшой загрузчик в дереве

```tsx
import { createBrowserRouter } from "react-router-dom";
import { loadText } from "./data/loadText";

export const router = createBrowserRouter([{
  path: "books/:bookId/read",
  loader: loadText,
  lazy: () => import("./routes/reader"),
  ErrorBoundary: ReaderLoadError
}]);
```

В React Router 6.30 с data router статический `loader` может выполняться параллельно с разрешением `lazy`. Модуль `reader` экспортирует `Component`. Сама граница `ReaderLoadError` импортирована заранее, поэтому доступна даже при сбое загрузки модуля. Если импортировать тяжёлый парсер внутри `loadText` статически, он может вернуться в начальную сборку.

## Проверка выпуска

Откройте холодный каталог и проверьте, что парсер отсутствует в стартовых файлах. По клику на книгу сравните начало запросов текста и JS. Если они идут последовательно, проверьте расположение загрузчика. Затем оставьте вкладку старой версии открытой на время тестового релиза и перейдите к книге. Пропажа старого файла указывает на проблему [[CDN|порядка публикации]].

[[Route-level Code Splitting|Основы разделения кода]] · [[Data Loaders (Роутинг)]] · [React Router 6.30 о lazy](https://reactrouter.com/6.30.3/route/lazy)
