# Race Conditions (Состояние гонки)

## Инженерная история: Кто пришел последним, тот и прав? Нет.

Представьте живой поиск (Autocomplete). Пользователь быстро вводит "A", затем "B".
1. Посылается запрос `GET /search?q=A`
2. Посылается запрос `GET /search?q=AB`

Сеть непредсказуема. Сервер может долго искать "A", но быстро ответить на "AB". В результате браузер сначала получает ответ для "AB" и рисует его. А через долю секунды приходит задержавшийся ответ "A" и перезаписывает результаты! На экране в инпуте написано "AB", а результаты поиска показаны для буквы "A".

Это классический баг **Race Condition (Состояние гонки)**. Проблема возникает из-за асинхронной природы интернета: порядок отправки запросов не гарантирует такого же порядка получения ответов.

## Как это работает на практике

Решение проблемы заключается в отмене предыдущих (устаревших) запросов или, как минимум, в игнорировании их результатов. В современном вебе для этого используется `AbortController`, который позволяет прервать HTTP-запрос на уровне браузера, экономя и трафик, и процессорное время.

```mermaid
sequenceDiagram
    participant UI
    participant Network
    participant API

    UI->>Network: Request 1: "A"
    Network->>API: Processing "A" (Slow)

    UI->>Network: Request 2: "AB" (Aborts Req 1)
    Network--xAPI: Connection Closed for "A"

    Network->>API: Processing "AB" (Fast)
    API-->>Network: Response "AB"
    Network-->>UI: Update UI with "AB"
```

## Примеры кода

### ❌ Антипаттерн: Наивный useEffect

Классическая ошибка React-разработчиков. Результат запроса "A" может прийти позже "AB" и перезаписать стейт.

```javascript
function Search({ query }) {
  const [results, setResults] = useState([]);

  useEffect(() => {
    // Плохо: Нет отмены или проверки актуальности!
    fetch(`/search?q=${query}`)
      .then(res => res.json())
      .then(data => setResults(data));
  }, [query]);
}
```

### ✅ Правильное решение: Игнорирование или AbortController

Запросу передаём сигнал. Перед изменением состояния проверяем его повторно, включая ветку ошибки. При смене поисковой строки предыдущий эффект завершается.

```js
useEffect(() => {
  const controller = new AbortController()
  const { signal } = controller
  async function search() {
    try {
      const params = new URLSearchParams({ q: query })
      const response = await fetch('/search?' + params, { signal })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const rows = await response.json()
      if (!signal.aborted) setResults({ query, rows })
    } catch (error) {
      if (!signal.aborted) setResults({ query, error })
    }
  }
  void search()
  return () => controller.abort()
}, [query])
```

## Что проверять при повторном входе

Сравните `results.query` с текущим запросом перед отрисовкой. Особенно важен переход A → AB → A. Равенство строк не отличает первый запуск от третьего, поэтому для каждого запуска создаём отдельный сигнал. [[Карточка товара — проверка данных и смена маршрута]] воспроизводит эту проблему с управляемыми промисами.

Отмена прекращает ожидание на стороне клиента и может остановить чтение тела. Она не гарантирует завершения операции на сервере или закрытия TCP-соединения. Например, HTTP/2 поддерживает отмену отдельного потока. Для изменения заказа дополнительно понадобится серверная защита от повторной записи.

[[Очередь запросов и отмена]] · [MDN · AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort) · [Fetch Standard](https://fetch.spec.whatwg.org/#http-network-fetch)
