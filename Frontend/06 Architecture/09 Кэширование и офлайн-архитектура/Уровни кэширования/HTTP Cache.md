# HTTP Cache

HTTP-кеш хранит представления ресурсов в браузере или промежуточном кеше. Свежий ответ можно использовать по правилам `Cache-Control` и `Vary`. Для проверки изменившегося ресурса клиент может передать валидатор `If-None-Match` с сохранённым `ETag`. При ответе `304 Not Modified` кеш переиспользует сохранённое тело. [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html)

| Что отдаём | Пример политики | Условие |
| --- | --- | --- |
| Файлы с хешем в имени | `public, max-age=31536000, immutable` | Новое содержимое получает новый URL |
| Общий HTML, который нужно проверять при повторном обращении | `no-cache` и валидатор | Хранение допустимо, переиспользование требует ревалидации |
| Ответ для конкретного пользователя | `private, no-cache` или `no-store` для чувствительного ответа | `private` исключает shared cache. `no-store` запрещает сохранять текущий ответ HTTP-кешам |
| Публичные данные с CDN | `public` и явные сроки `max-age` / `s-maxage` | Выбранные параметры запроса входят в ключ, политика CDN проверена |

`Vary: Accept-Language` разделяет варианты по заголовку языка, если HTML действительно от него зависит. Для приватного SSR отдельно проверь HTML и payload двух аккаунтов через тот же CDN. Cache Storage Service Worker, кеш запросов и browser HTTP cache живут по разным политикам. [RFC 9111, вычисление ключей с Vary](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.1)

[[Cache TTL]] · [[Service Worker Cache]] · [[Cache Invalidation (Статика и CDN)]]

## Условный запрос

```mermaid
sequenceDiagram
    participant B as Браузер
    participant S as Сервер
    B->>S: GET /catalog
    S-->>B: 200 с телом и ETag
    Note over B: Копия требует ревалидации
    B->>S: GET /catalog с If-None-Match
    alt Представление не изменилось
        S-->>B: 304 без тела
        Note over B: Использует сохранённое тело
    else Представление изменилось
        S-->>B: 200 с новой версией
    end
```
