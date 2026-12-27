# Архитектура Next.js App Router

Страницы и layouts в App Router по умолчанию являются Server Components. Они читают серверные данные, а часть дерева с состоянием, эффектами и обработчиками событий выделяется в Client Components. Директива `'use client'` задаёт вход в клиентский граф модулей. На первой загрузке сервер может включить HTML для этих компонентов, а их JavaScript подключает интерактивность при гидратации. [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

```mermaid
flowchart LR
    Request["Вход на маршрут"] --> Tree["Серверное дерево"]
    Tree --> HTML["HTML для первого показа"]
    Tree --> Payload["RSC payload"]
    HTML --> Browser["Браузер"]
    Payload --> Browser
    JS["JavaScript Client Components"] --> Browser
```

## Границы, которые стоит нарисовать

- **Доступ к данным.** Приватные ключи и доступ к БД остаются в серверных модулях. Передавай в Client Components ровно нужные сериализуемые поля.
- **Мутации.** Server Actions подходят для действий в UI и интеграции с обновлением интерфейса. Route Handlers подойдут для HTTP-контракта с другими потребителями. В обоих случаях проверяй права и входные данные на сервере. [Mutating Data](https://nextjs.org/docs/app/getting-started/mutating-data)
- **Кеширование.** Различай кеш данных, предварительно построенный результат и клиентское переиспользование компонентов при навигации. С Cache Components используют явные границы кеширования, например `use cache` для подходящих общих данных и Suspense для динамических частей. При миграции сверь настройки и правила ревалидации для версии проекта. [Next.js Caching](https://nextjs.org/docs/app/getting-started/caching)

**Практика.** Спроектируй публичную карточку книги и приватную кнопку обновления прогресса. Отметь, что попадёт в HTML и payload, какая часть гидратируется и кто проверит право на изменение.

[[Server Components (Rendering)]] · [[Server Actions (Rendering)]] · [[Rendering Strategy Selection]]
