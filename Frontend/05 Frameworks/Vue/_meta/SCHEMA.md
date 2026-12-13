---
type: meta
tags:
  - vue/meta
  - vue/meta/schema
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# Схема метаданных базы Vue

Единый YAML-frontmatter для всех заметок. Нужен, чтобы база агрегировалась запросами Dataview, а не только глазами: «все заметки по роутеру», «всё экспериментальное», «что не проверялось дольше полугода».

## Обязательные поля

```yaml
---
type: note          # note | hub | internal | meta | moc | decision | practice
tags:               # 1–3 тега из TAXONOMY.md, первый — раздел
  - vue/router
level: middle       # basic | middle | senior | internals | meta
status: stable      # stable | experimental | legacy | meta
verified: 2026-12-13 # дата последней проверки фактов
vue_version: "3.5.47"
---
```

| Поле | Значения | Смысл |
|---|---|---|
| `type` | `note`, `hub`, `internal`, `meta`, `moc`, `decision`, `practice` | Что это за файл. `hub` — индекс раздела, `internal` — разбор исходников, `moc` — карта, `decision` — сравнение вариантов, `practice` — упражнение |
| `tags` | см. [[TAXONOMY]] | Первый тег — раздел (`vue/router`), второй — подраздел (`vue/state/pinia`), третий — сквозная тема при необходимости |
| `level` | `basic`, `middle`, `senior`, `internals`, `meta` | Для кого заметка. `internals` — только для тех, кто читает исходники |
| `status` | `stable`, `experimental`, `legacy`, `meta` | Стабильность описанного API. `experimental` — Suspense, RSC, Vapor, typed routes, data loaders; `legacy` — Vuex, mixins, миграция с Vue 2 |
| `verified` | `YYYY-MM-DD` | Когда последний раз сверялись версии/API. Просроченное (>6 мес.) видно запросом |
| `vue_version` | строка | Версия Vue, относительно которой написана заметка |

## Необязательные поля

```yaml
aliases:                     # альтернативные имена для ссылок и поиска
  - Vue Router 4
canonical: "[[Reactivity in Depth]]"   # для 99 Internals: где канонический разбор темы
```

- `aliases` — чтобы `[[Vue Router 4]]` и `[[Nuxt 3+]]` продолжали резолвиться после переименований.
- `canonical` — только у `internal`-заметок. Означает: «пользовательская семантика и примеры — там, здесь — устройство исходников». Карта соответствий — [[Canonical Map]].

## Dataview: типовые запросы

Все заметки раздела:

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/router AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

Только экспериментальное:

```dataview
LIST
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "experimental"
SORT file.name ASC
```

Просроченная проверка (больше 180 дней):

```dataview
TABLE verified AS "Проверено", level AS "Уровень"
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE date(today) - verified > dur(180 days)
SORT verified ASC
```

Заметки для сеньора:

```dataview
LIST
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior" OR level = "internals"
SORT file.name ASC
```

Канон для внутренностей:

```dataview
TABLE canonical AS "Каноническая заметка"
FROM #vue/internals
WHERE canonical
SORT file.name ASC
```

## Правила заполнения

1. Новая заметка получает `type`, `tags`, `level`, `status`, `verified`, `vue_version` — без исключений.
2. `verified` обновляется при реальной сверке фактов, а не при косметической правке.
3. Если тема экспериментальная, `status: experimental` ставится и в заметке, и в MOC-запросе она попадёт в отдельный список.
4. `canonical` ставится только в `99 Internals`; обратная ссылка из канонической заметки — в секции «Связанное».
5. Теги не выдумывать: список допустимых — в [[TAXONOMY]]. Новый тег добавляется туда же с описанием.

## Проверка

Метаданные валидируются скриптом `tools/ci/check_vault.py`:

- frontmatter парсится как YAML;
- есть все обязательные поля;
- `type`, `level`, `status` — из допустимых значений;
- `verified` — валидная дата;
- `tags` — непустой список;
- все wikilinks (вне кода) ведут на существующие заметки.

Запуск локально: `python3 tools/ci/check_vault.py "Frontend/05 Frameworks/Vue"`.

## Связанное

- [[TAXONOMY]] — дерево тегов.
- [[00 MOC]] — глобальная карта базы.
- [[Vue]] — главный хаб.
