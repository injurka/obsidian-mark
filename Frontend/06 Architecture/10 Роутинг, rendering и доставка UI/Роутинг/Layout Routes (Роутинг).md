# Layout Routes · оболочка без нового сегмента URL

У каталога и описания книги общий поиск. В полноэкранной читалке он мешает. Хочется менять оболочку независимо от публичных адресов и сохранять текст поиска между страницами каталога.

```mermaid
flowchart TD
  P["Корень"] --> L["LibraryShell · общий поиск"]
  L --> C["/books"]
  L --> B["/books/42"]
  P --> R["/books/42/read · Reader"]
```

## Граница времени жизни

```tsx
import { Outlet, Route, Routes } from "react-router-dom";

function LibraryShell() {
  return <>
    <label>Поиск <input type="search" /></label>
    <Outlet />
  </>;
}

export function AppRoutes() {
  return <Routes>
    <Route element={<LibraryShell />}>
      <Route path="books" element={<Catalog />} />
      <Route path="books/:bookId" element={<Description />} />
    </Route>
    <Route path="books/:bookId/read" element={<Reader />} />
  </Routes>;
}
```

Фрагмент рендерится внутри браузерного роутера. Компоненты страниц импортирует приложение. У родительского `Route` нет `path`. Он добавляет оболочку и точку вывода, сохраняя адреса короткими.

## Проверка на поисковой строке

Введите «архитектура» и перейдите на описание книги по клиентской ссылке. Поле останется на экране со своим значением, пока сохраняется экземпляр `LibraryShell`. Откройте чтение. Оболочка каталога размонтируется и локальный ввод потеряется. Если после возврата нужен тот же результат поиска, перенесите запрос в [[URL State]] и сохраните ссылку поиска в истории.

Используйте [[Nested Routes (Роутинг)|родительский маршрут с путём]], когда страницы также разделяют идентификатор ресурса. Здесь общая только раскладка.

[[Layout Routes|Основы компоновки маршрутов]] · [React Router об Outlet](https://reactrouter.com/api/components/Outlet)
