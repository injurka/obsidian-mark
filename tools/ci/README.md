# CI базы знаний Vue

Проверки, которые не дают базе развалиться: метаданные, ссылки, схемы, Markdown, дрейф версий.

## Что проверяется

| Скрипт | Что делает | Падает при |
|---|---|---|
| `check_vault.py` | YAML-frontmatter (обязательные поля, допустимые значения, дата), H1, баланс code fence, wikilinks (вне кода), пустые файлы, `canonical`-цели | ошибке структуры или битой ссылке |
| `check_mermaid.mjs` | парсит каждый `mermaid`-блок через Mermaid 11 в jsdom | синтаксической ошибке схемы |
| `markdownlint-cli2` | структурный линт (заголовки, fence-язык, финальный перевод строки) | нарушении включённых правил |
| `check_versions.py` | сравнивает `versions.json` с npm `dist-tags.latest` | расхождении версий (по расписанию) |

Косметические правила Markdown (длина строк, blank lines, таблицы) отключены: база большая, шум от них перекрывает полезные сигналы. Правило MD024 (дубли заголовков) тоже отключено: в заметках-интервью названия тем повторяются осознанно. Включённые правила перечислены в `.markdownlint-cli2.jsonc`.

## Локальный запуск

```bash
# всё сразу
bash tools/ci/run.sh

# по отдельности
python3 tools/ci/check_vault.py "Frontend/05 Frameworks/Vue"
npm install --prefix tools/ci --no-audit --no-fund
node tools/ci/check_mermaid.mjs "Frontend/05 Frameworks/Vue"
npx --yes markdownlint-cli2 --config tools/ci/.markdownlint-cli2.jsonc
python3 tools/ci/check_versions.py
```

Требования: Python 3.10+ с PyYAML, Node 20+ (для Mermaid).

## Версии

`versions.json` — «закреплённые» версии, относительно которых написана база. Проверка идёт по npm `latest`:

```bash
python3 tools/ci/check_versions.py                 # отчёт, exit 1 при дрейфе
python3 tools/ci/check_versions.py --format markdown
python3 tools/ci/check_versions.py --update        # обновить pins после ревизии заметок
```

Порядок при дрейфе: обновить затронутые заметки (врезка «Актуально на…», `vue_version`), затем `--update`, затем коммит.

## GitHub Actions

`.github/workflows/vue-vault-ci.yml`:

- **vault-checks** — на push/PR, затрагивающий `Frontend/05 Frameworks/Vue/**` или `tools/ci/**`: frontmatter+links, Mermaid, markdownlint.
- **release-drift** — по расписанию (1-е число месяца) и вручную: сравнивает `versions.json` с npm и открывает/обновляет issue с меткой `vault-ci`.

Deploy-workflow репозитория (`Build & Deploy to S3`) не затрагивается: новый workflow имеет свои path-фильтры.

## Добавление проверки

1. Новый скрипт — в `tools/ci/`, с явным exit-кодом (0/1).
2. Добавить шаг в `run.sh` и в workflow.
3. Если правило спорное — сначала warning, потом error: база не должна краснеть из-за стиля.
