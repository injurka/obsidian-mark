# Границы ошибок интерфейса

Граница ошибок определяет, какая часть UI заменяется на fallback при сбое рендера. Поставь её вокруг маршрута или независимо работающего блока. Для читалки сбой блока анализа должен оставлять текст и навигацию доступными.

```mermaid
flowchart TD
    App["Читалка"] --> Reader["Текст и навигация"]
    App --> Boundary["Граница блока анализа"]
    Boundary --> Healthy["Анализатор"]
    Boundary -->|Ошибка| Fallback["Сообщение и повтор"]
```

- **React.** Error Boundary обрабатывает ошибки рендера потомков. Для событий, фоновых промисов и серверного рендера используй соответствующие границы и обработчики среды. [React Error Boundary](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary)
- **Vue.** `onErrorCaptured` ловит ошибки от потомков в поддерживаемых фазах. Для fallback переключай ветку рендера, чтобы не повторить тот же сбой. Общий `app.config.errorHandler` помогает с диагностикой. [Vue onErrorCaptured](https://vuejs.org/api/composition-api-lifecycle.html#onerrorcaptured)
- **Ожидаемые сбои.** Ошибки загрузки, запрет доступа и операция, ожидающая отправки, имеют свои состояния интерфейса. Показывай подходящее действие и сохраняй пользовательский ввод, когда это возможно.

[[Fallback UI]] · [[Graceful Degradation]] · [[Frontend Observability]]
