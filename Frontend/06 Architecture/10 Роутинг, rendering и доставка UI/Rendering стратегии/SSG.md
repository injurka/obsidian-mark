# Static Site Generation (SSG)

Для раздела документации, который обновляют только при выпуске версии, удобно сгенерировать HTML заранее. При **SSG** приложение выполняет работу во время сборки, а готовые страницы можно раздать со статического хостинга или CDN.

Получение документа всё ещё зависит от сети, кеша и размера ответа. Но при попадании в кеш читатель не ждёт, пока сервер запросит статью из CMS и заново выполнит шаблон. Основная цена переносится на выпуск. Если редактор исправит опечатку, старый текст останется в опубликованном файле до обновления артефакта и его копий.

## Архитектура работы

```mermaid
sequenceDiagram
    participant D as Data Source (CMS/DB)
    participant B as Build Server (CI/CD)
    participant C as CDN
    participant U as Client (Browser)

    Note over D,B: 1. Build Time
    B->>D: Fetch data for all pages
    D-->>B: Data
    B->>B: Render HTML & JS bundles
    B->>C: Upload static assets

    Note over C,U: 2. Runtime (Any time)
    U->>C: GET /page
    C-->>U: Готовый HTML
```

## Пример Next.js Pages Router

```jsx
// Паттерн: Предварительная генерация путей и данных
export async function getStaticPaths() {
  const response = await fetch('https://api.example.com/posts')
  if (!response.ok) throw new Error('Не удалось получить список статей')
  const posts = await response.json()
  const paths = posts.map(post => ({ params: { id: post.id.toString() } }));
  
  return { paths, fallback: false }; // fallback: false значит отдавать 404 для неизвестных путей
}

export async function getStaticProps({ params }) {
  const response = await fetch(`https://api.example.com/posts/${encodeURIComponent(params.id)}`)
  if (response.status === 404) return { notFound: true }
  if (!response.ok) throw new Error('Не удалось загрузить статью')
  const post = await response.json()
  
  return {
    props: { post },
  };
}

export default function Post({ post }) {
  return (
    <article>
      <h1>{post.title}</h1>
      <p>{post.content}</p>
    </article>
  );
}
```

При этой конфигурации неизвестный путь возвращает 404. Ошибка источника во время сборки приводит к сбою сборки, поэтому публиковать новую версию стоит только при успехе всех нужных проверок. [Next.js · getStaticProps](https://nextjs.org/docs/pages/building-your-application/data-fetching/get-static-props)

## Когда подход подходит

1. **Предсказуемая свежесть.** Для архива документации одна сборка на выпуск удобна. Для ежедневного каталога задай допустимый возраст данных и сравни пересборку затронутых страниц с [[ISR]] и [[SSR]].
2. **Стоимость выпуска.** Время зависит от числа изменённых страниц, параллелизма и лимитов CMS. Замерь холодную сборку и пересборку одного изменённого раздела.
3. **Персонализация.** В статическом HTML оставь общее описание. Вопрос, купил ли читатель книгу, требует отдельного запроса в контексте пользователя.
4. **Поведение страницы.** Обычные ссылки доступны сразу после разбора HTML. Интерактивным компонентам может потребоваться [[Hydration (Архитектура)|гидратация]]. Проверь первый клик при медленной загрузке клиентского модуля.
