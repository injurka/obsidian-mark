---
type: moc
tags:
  - vue/moc
  - vue/data
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 11 Data Fetching

Серверное состояние: TanStack Query, Pinia Colada, GraphQL, Nuxt. **8 заметок**, тег `#vue/data`.

## С чего начать

- [[Data Fetching Fundamentals]] — senior, stable
- [[TanStack Query (Vue Query)]] — senior, stable
- [[Pinia Colada (Official Async State)]] — senior, stable
- [[Nuxt Fetching (useFetch, useAsyncData)]] — senior, stable
- [[Cache Invalidation & Optimistic Updates]] — senior, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/data AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/data AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/data AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/data AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/data` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
