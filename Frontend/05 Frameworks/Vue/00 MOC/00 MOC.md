---
type: moc
tags:
  - vue/moc
  - vue/meta
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# 00 MOC: карта базы Vue

В базе **411 Markdown-файлов**, включая карты, практику и служебные страницы. Из них 160 разборов исходников.
Карты разделов собирают заметки запросами Dataview по тегам; структура папок остаётся для навигации.

## Карты разделов

| Раздел | Заметок | MOC |
|---|---:|---|
| 01 Core Concepts | 54 | [[MOC 01 Core Concepts]] |
| 02 Reactivity | 27 | [[MOC 02 Reactivity]] |
| 03 Async UI & SSR | 9 | [[MOC 03 Async UI & SSR]] |
| 04 State Management | 13 | [[MOC 04 State Management]] |
| 05 Routing | 11 | [[MOC 05 Routing]] |
| 06 Styling & UI | 14 | [[MOC 06 Styling & UI]] |
| 07 Performance | 9 | [[MOC 07 Performance]] |
| 08 Testing | 9 | [[MOC 08 Testing]] |
| 09 Architecture | 9 | [[MOC 09 Architecture]] |
| 10 Ecosystem | 18 | [[MOC 10 Ecosystem]] |
| 11 Data Fetching | 8 | [[MOC 11 Data Fetching]] |
| 12 Advanced Topics | 11 | [[MOC 12 Advanced Topics]] |
| 13 Handbook | 18 | [[MOC 13 Handbook]] |
| 99 Internals | 160 | [[MOC 99 Internals]] |

| Служебное | | |
|---|---|---|
| Схема метаданных | — | [[SCHEMA]] |
| Таксономия тегов | — | [[TAXONOMY]] |
| Каноны тем | — | [[Canonical Map]] |
| Решения по стеку | 11 | [[MOC Decisions]] |
| Практика | 8 | [[Practice]] |

## Вся база

```dataview
LIST
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## Что требует внимания

### Экспериментальное

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "experimental"
SORT level ASC, file.name ASC
```

### Legacy

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "legacy"
SORT level ASC, file.name ASC
```

### Давно не проверялось

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE date(today) - verified > dur(180 days)
SORT level ASC, file.name ASC
```

### Заметки без канона среди внутренностей

```dataview
LIST
FROM #vue/internals
WHERE !canonical
```

## Как читать

- Новичку: [[MOC 01 Core Concepts]] → [[MOC 02 Reactivity]] → [[MOC 04 State Management]] → [[MOC 05 Routing]].
- Практику: [[MOC 07 Performance]] → [[MOC 11 Data Fetching]] → [[MOC 09 Architecture]].
- Собеседования: [[MOC 13 Handbook]] → [[MOC 02 Reactivity]] → [[MOC 07 Performance]].
- Вглубь: [[MOC 99 Internals]].

## Связанное

- [[Vue]]
- [[SCHEMA]]
- [[TAXONOMY]]
- [[Canonical Map]]
