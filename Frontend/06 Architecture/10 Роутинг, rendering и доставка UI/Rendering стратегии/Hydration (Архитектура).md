# Hydration · как сохранить первый снимок данных

Сервер отдал страницу с кнопкой «Добавить закладку». Браузер прочитал локальные данные и при первом рендере сразу вывел «Убрать закладку». Для React это разные деревья. Разногласие о состоянии нужно разрешить в понятный момент.

```mermaid
sequenceDiagram
  participant S as Сервер
  participant H as HTML
  participant R as React в браузере
  participant L as Локальные данные
  S->>H: Текст и начальный снимок
  H->>R: Те же bookId и saved
  R->>R: hydrateRoot с исходным снимком
  R->>L: Прочитать состояние после подключения
  L-->>R: Локальная отметка
  R->>R: Отдельное обновление интерфейса
```

## Пример локальной закладки

Для примера закладка принадлежит конкретному браузеру. Сервер не знает её значения, поэтому обе стороны сначала показывают нейтральную подпись.

```tsx
import { useEffect, useState } from "react";

function LocalBookmark({ bookId }: { bookId: string }) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const key = "bookmark:" + bookId;
  useEffect(() => {
    setSaved(localStorage.getItem(key) === "yes");
  }, [key]);
  if (saved === null) return <span>Проверяем закладку…</span>;
  return <button onClick={() => {
    localStorage.setItem(key, saved ? "no" : "yes");
    setSaved(!saved);
  }}>{saved ? "Убрать закладку" : "Добавить закладку"}</button>;
}
```

Родитель выводит `<LocalBookmark key={bookId} bookId={bookId} />`, чтобы при смене книги не показывать предыдущее значение. Для рабочего приложения предусмотрите отказ локального хранилища. Если закладка синхронизируется с учётной записью, определите порядок согласования версий отдельно.

## Диагностика

Сравните исходный HTTP-ответ, DOM после HTML-парсера и значения первого клиентского рендера. Повторите с разным часовым поясом и сохранённой закладкой. Проверьте отсутствие предупреждений гидратации и работу первого клика. При ручном `hydrateRoot` соберите ошибки через `onRecoverableError`. Подавление предупреждения оставляет расхождение в модели.

[[Hydration|Основы гидратации]] · [[SSR]] · [[Progressive Hydration (Rendering стратегии)]] · [[Performance и Rendering]] · [Контракт hydrateRoot](https://react.dev/reference/react-dom/client/hydrateRoot)
