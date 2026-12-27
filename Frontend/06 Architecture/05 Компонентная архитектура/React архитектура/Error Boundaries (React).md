# Error Boundaries

**Error Boundaries (Предохранители / Границы ошибок)** — это React-компоненты, которые перехватывают поддерживаемые React ошибки в дочернем дереве, логируют их и отображают запасной (fallback) пользовательский интерфейс вместо сломанного дерева компонентов.

## Какую боль мы решаем?
До появления Error Boundaries (в React 16), любая необработанная ошибка в методе рендера или хуках дочернего компонента приводила к "размонтированию" (unmount) всего приложения. Пользователь видел просто белый экран смерти (White Screen of Death). Это недопустимо для Production-приложений. Error Boundaries локализуют аварию, позволяя остальной части интерфейса (например, сайдбару или навигации) продолжать работать.

## Как это работает?
В React концепция Error Boundary до сих пор (на момент написания) реализуется **только через классовые компоненты** (методы `static getDerivedStateFromError()` и `componentDidCatch()`). Хотя существуют библиотеки (например, `react-error-boundary`), которые оборачивают это в удобные компоненты или хуки.

```mermaid
graph TD
    App[App] --> Header[Header]
    App --> EB{Error Boundary}
    
    EB -->|Success| Main[Main Content]
    EB -->|Error| Fallback[Fallback UI]
    
    Main --> BrokenComponent[Faulty Component 💥]
    
    style BrokenComponent fill:#fca5a5,stroke:#b91c1c
    style Fallback fill:#fef08a,stroke:#a16207
    style EB fill:#cbd5e1,stroke:#334155
```

### Наглядный пример

**Правильное решение (Использование границы):**
```tsx
import { ErrorBoundary } from 'react-error-boundary';

function Fallback({ resetErrorBoundary }: { resetErrorBoundary: () => void }) {
  return (
    <div role="alert">
      <p>Не удалось отобразить виджет.</p>
      <button onClick={resetErrorBoundary}>Попробовать снова</button>
    </div>
  );
}

const Dashboard = () => {
  return (
    <ErrorBoundary FallbackComponent={Fallback} onReset={() => resetData()}>
      <WidgetThatMightFail />
    </ErrorBoundary>
  );
};
```

## Неочевидные нюансы и границы применимости
* **Где они НЕ работают:** Error Boundaries перехватывают ошибки только в фазе рендеринга, методах жизненного цикла и конструкторах дочерних элементов. Они **не поймают** ошибки в:
  1. Обработчиках событий (например, `onClick` — там нужен обычный `try/catch`).
  2. Обычных асинхронных колбэках, например в `setTimeout`. Исключения из действия внутри React transition могут обрабатываться ближайшей границей.
  3. Server Side Rendering (SSR). При streaming React может отправить fallback от ближайшего Suspense, а клиентская граница обработает ошибку, если она повторится на клиенте.
  4. Ошибки в самом компоненте Error Boundary.
* **Гранулярность.** Используй границу уровня маршрута и дополнительные границы для блоков, которые могут отказать независимо.
* **Восстановление:** Всегда предоставляйте пользователю возможность восстановить работу (кнопка "Retry" или сброс стейта, вызвавшего ошибку), иначе вы просто замените белый экран на красивую, но бесполезную заглушку.

[React Component](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary) · [[Error Boundaries (Resilience)]]
