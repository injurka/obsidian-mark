# Контейнеризация SSR и статики · переключение между выпусками

У статического каталога на диске уже есть `index.html`. При SSR документ собирает серверный процесс. В обоих случаях готовый HTML ссылается на клиентский код конкретной версии, который нужен браузеру даже после переключения трафика.

```mermaid
flowchart TD
  U["Запрос документа"] --> H{"Как получают HTML?"}
  H -->|Статика| N["Nginx · готовый index.html"]
  H -->|SSR| S["Сервер выпуска и его манифест"]
  N --> B["Браузер"]
  S --> B
  B --> A["Общее хранилище файлов A и B"]
```

| Режим | Что выпускаем | Что запускаем |
| --- | --- | --- |
| Vite SPA | `dist/index.html` и ресурсы `dist/assets/` | Статический сервер |
| Nuxt с Node-пресетом | Каталог `.output` с серверной и публичной частями | `node .output/server/index.mjs` |
| Next.js с `output: "standalone"` | `.next/standalone` и отдельно клиентские `.next/static`, при наличии `public` | `node server.js` из подготовленного каталога |

## Локальный стенд для двух версий

После [[Внутреннее устройство (Webpack, Vite, Rollup)|сборок A и B]] сохраните файл `serve.mjs`. Режим `/` читает готовый документ, `/ssr` составляет HTML при запросе из манифеста текущей версии. Это простая серверная генерация строки без гидратации фреймворка. Стенд рассчитан на локальную проверку JS-файлов мини-проекта.

```js
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";

const text = file => readFileSync(file, "utf8");
createServer((req, res) => {
  const [active, keep] = text("mode.txt").trim().split(/\s+/);
  const path = new URL(req.url, "http://localhost").pathname;
  const root = "dist-" + active;
  let mime = "text/html";
  let body;
  if (path === "/") {
    body = text(root + "/index.html");
  } else if (path === "/ssr") {
    const manifest = JSON.parse(text(root + "/.vite/manifest.json"));
    const entry = manifest["index.html"].file;
    body = '<!doctype html><meta charset="utf-8"><h1>Книга 42</h1>' +
      '<button id="open">Читать</button><p id="status">Каталог ' + active + '</p>' +
      '<script type="module" src="/' + entry + '"></script>';
  } else if (/^\/assets\/[a-zA-Z0-9_-]+\.js$/.test(path)) {
    const files = [root + path];
    if (keep === "both") files.push("dist-A" + path, "dist-B" + path);
    const file = files.find(existsSync);
    if (file) body = readFileSync(file);
    mime = "text/javascript";
  }
  const status = body === undefined ? 404 : 200;
  if (status === 404) mime = "text/plain";
  console.log(active, keep, req.method, path, status, mime);
  res.writeHead(status, { "Content-Type": mime + "; charset=utf-8",
    "Cache-Control": "no-cache" });
  res.end(body ?? "Not found");
}).listen(4173, "127.0.0.1");
```

В первом терминале запустите сервер из каталога со сборками.

```sh
echo 'A only' > mode.txt
node serve.mjs
```

Во втором терминале меняйте строку режима в том же каталоге. В каждом окне браузера дождитесь надписи «Каталог A» или «Каталог B» до переключения. Для воспроизведения холодных запросов используйте независимые профили или контексты браузера без общего кэша.

| Шаг | Что сделать | Что увидеть |
| --- | --- | --- |
| 1 | Открыть `http://127.0.0.1:4173/` в двух вкладках A, ничего не нажимать | В обеих загружен основной JS версии A |
| 2 | `echo 'B only' > mode.txt`, кликнуть «Читать» в первой A | GET за модулем A даёт 404 и сообщение об ошибке |
| 3 | Открыть новую вкладку по `/` и нажать «Читать» | Появляется «Текст B» |
| 4 | `echo 'B both' > mode.txt`, открыть чтение во второй A | Появляется «Текст A» при активном входе B |
| 5 | Открыть `/ssr` в новой вкладке B без клика | Сервер отдал заголовок и ссылку на вход B |
| 6 | `echo 'A both' > mode.txt`, нажать «Читать» в открытой B | Старый для сервера клиент получает «Текст B» |
| 7 | Заново открыть `/ssr` и нажать «Читать» | После отката загружается «Текст A» |

Для контрольного GET возьмите каждый реальный путь из отчёта. Оба запроса после отката должны дать 200 и тип JavaScript. Фактические строки журнала приведены в [[Infrastructure]].

```sh
for version in A B; do
  file=$(node -p "require('./dist-$version/release.json').lazy[0]")
  curl -sS -o /dev/null -w "%{http_code} %{content_type}\n" "http://127.0.0.1:4173/$file"
done
```

## Что изменить в контейнере статики

В многоэтапной сборке Node.js нужен для создания файлов, в конечном образе остаётся Nginx. Пример использует npm и `package-lock.json`. В `.dockerignore` исключите `node_modules`, старые `dist*`, `.git` и локальные секреты. Если [[Настройка пайплайнов (GitHub Actions, GitLab CI)|CI уже проверил архив]], скопируйте распакованные файлы сразу в конечный образ, чтобы избежать второй сборки.

```dockerfile
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG RELEASE
RUN test -n "$RELEASE" && RELEASE="$RELEASE" npm run build && node check-release.mjs dist

FROM nginx:alpine
COPY default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/index.html /usr/share/nginx/html/index.html
COPY --from=build /app/dist/assets/ /usr/share/nginx/html/assets/
```

Строку выпуска передайте как `--build-arg RELEASE=A`. Для этого мини-проекта `default.conf` разделяет обработку файлов и маршрутов SPA.

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;

    location ^~ /assets/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
    location = /index.html {
        add_header Cache-Control "no-cache";
    }
    location / {
        try_files $uri /index.html;
    }
}
```

Сам образ содержит только одну версию. При обычной замене образа он воспроизводит режим `only`. Для режима `both` публикуйте версионированные файлы в общее хранилище до смены HTML, направьте туда запросы `/assets/` и сохраняйте их на согласованное время. Проверьте также поведение отрицательного кэширования у CDN. Даже после возврата файла ранее сохранённый 404 может оставаться видимым.

## Что изменить при SSR

У Nuxt с Node-пресетом копируйте весь результат `.output` из этапа сборки, а не только публичные файлы. Пример конечного этапа для сборки Nuxt с именем `build` и рабочим каталогом `/app`.

```dockerfile
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build --chown=node:node /app/.output/ ./.output/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
USER node
CMD ["node", ".output/server/index.mjs"]
```

Для отдельного проекта Next.js включите `output: "standalone"`. Если статические ресурсы обслуживает сам Node-сервер, скопируйте `.next/standalone/` в рабочий каталог, `.next/static/` в `.next/static/` и существующий `public/` в `public/`. Эти каталоги не входят автоматически в standalone. Проверьте пути для монорепозитория.

При откате SSR одновременно верните сервер, его шаблоны и соответствующий манифест. Сохраните клиентские файлы обеих версий и сравните HTML через разные реплики. Отдельно проверьте, понимает ли API запросы уже открытых клиентов B.

[[CDN]] · [[Rollback Strategy]] · [[Static Hosting]] · [Docker о нескольких этапах](https://docs.docker.com/build/building/multi-stage/) · [Nginx о try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html) · [Nuxt на Node.js](https://nuxt.com/docs/4.x/getting-started/deployment) · [Next.js standalone](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
