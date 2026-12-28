# Настройка пайплайнов · GitHub Actions и GitLab CI

Тесты исходников прошли, а браузер не находит модуль читалки. Между этими событиями сборка могла потерять файл при упаковке или публикации. Проверим результат сборки до передачи на стенд, затем проверим доставку того же комплекта.

```mermaid
flowchart LR
  L["Lock-файл и npm ci"] --> T["Проверки исходников"]
  T --> B["Одна сборка"]
  B --> C["Манифест и комплектность"]
  C --> A["Архив с меткой версии"]
  A --> S["Стенд · переключение A и B"]
  S --> P["Проверка старой и новой вкладок"]
```

## Проверка готового каталога

Сохраните `check-release.mjs` рядом с [[Внутреннее устройство (Webpack, Vite, Rollup)|двумя сборками мини-проекта]]. Скрипт проверяет, что точка входа связана с читалкой, отчёт плагина знает её имя, а локальные файлы и ссылки манифеста существуют.

```js
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { join } from "node:path";

const root = process.argv[2] || "dist";
const json = async file => JSON.parse(await readFile(join(root, file), "utf8"));
const manifest = await json(".vite/manifest.json");
const report = await json("release.json");
const entry = manifest["index.html"];
assert(entry.isEntry && entry.dynamicImports.includes("reader.js"));
const reader = manifest["reader.js"];
assert(reader.isDynamicEntry && report.lazy.includes(reader.file));
const html = await readFile(join(root, "index.html"), "utf8");
assert(html.includes(entry.file));
for (const part of Object.values(manifest)) {
  for (const file of [part.file, ...part.css || [], ...part.assets || []]) {
    assert((await readFile(join(root, file))).length > 0, file);
  }
  for (const id of [...part.imports || [], ...part.dynamicImports || []]) {
    assert(Object.hasOwn(manifest, id), id);
  }
}
console.log(report.release, entry.file, reader.file);
```

```sh
node check-release.mjs dist-A
node check-release.mjs dist-B
```

На стенде обе сборки прошли проверку. В отдельной копии A файл `assets/reader-Csbou8ta.js` перенесли за пределы ожидаемого пути. Проверка закончилась с `ENOENT`. При этом исходники и тесты не менялись. Здесь отдельный динамический модуль читалки — явное требование проекта. Если продукт сознательно включил его в начальную загрузку, пересмотрите и проверку.

## GitHub Actions

Минимальный workflow `.github/workflows/build.yml` рассчитан на GitHub.com, npm и закоммиченный `package-lock.json`. В проекте с линтером, проверкой типов и тестами поставьте соответствующие команды до сборки. У мини-проекта этих скриптов нет.

```yaml
name: reader-build
on: [push, pull_request]
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: RELEASE="$GITHUB_SHA" npm run build
      - run: node check-release.mjs dist
      - run: tar -czf reader.tar.gz -C dist .
      - uses: actions/upload-artifact@v7
        with:
          name: reader
          path: reader.tar.gz
          if-no-files-found: error
```

Архив создаётся из каталога `dist` вместе с `.vite/manifest.json`. Это важно при передаче через инструменты, способные исключать скрытые пути. Внутренний манифест можно оставить в архиве для диагностики и серверной сборки HTML, не открывая каталог `.vite` через HTTP.

## GitLab CI

В `.gitlab-ci.yml` разделим сборку и проверку уже распакованного архива. Задание проверки получает артефакт из `build`. Хранение скачанных пакетов npm ускоряет установку при попадании в кэш, а архив перенесёт конкретную версию результата независимо от состояния кэша.

```yaml
stages: [build, verify]
default:
  image: node:24-bookworm-slim

build:
  stage: build
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
  script:
    - npm ci --cache .npm --prefer-offline
    - RELEASE="$CI_COMMIT_SHA" npm run build
    - tar -czf reader.tar.gz -C dist .
  artifacts:
    paths: [reader.tar.gz]
    expire_in: 1 week

verify:
  stage: verify
  needs:
    - job: build
      artifacts: true
  script:
    - mkdir -p unpacked
    - tar -xzf reader.tar.gz -C unpacked
    - node check-release.mjs unpacked
```

## Где заканчивается эта проверка

Скрипт не проверяет MIME-тип HTTP-ответа, наличие ресурсов предыдущей версии на узлах CDN или фактический запуск JavaScript. Перед переключением трафика разверните полученный архив на стенде. Оставьте открытую вкладку A, опубликуйте файлы B, переключите HTML и впервые откройте чтение в обеих вкладках. Повторите после [[Rollback Strategy|отката]]. Сценарий и контрольные запросы есть в [[Контейнеризация SSR (Nuxt-Next) и статики (Nginx)]].

Для ускорения большого проекта измерьте самый долгий путь по зависимостям. [[Nx]] помогает выбрать затронутые проекты, а Playwright поддерживает разбиение набора тестов между исполнителями. Больше параллельных задач не гарантирует пропорционального ускорения при дорогой установке окружения.

[[Infrastructure]] · [[CI Quality Gates]] · [Установка Node.js в GitHub Actions](https://github.com/actions/setup-node) · [Передача артефактов GitHub](https://github.com/actions/upload-artifact) · [Кэш GitLab](https://docs.gitlab.com/ci/caching/) · [Артефакты GitLab](https://docs.gitlab.com/ci/jobs/job_artifacts/)
