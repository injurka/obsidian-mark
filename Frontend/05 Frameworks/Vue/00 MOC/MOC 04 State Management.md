---
type: moc
tags:
  - vue/moc
  - vue/state
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 04 State Management

Локальное состояние, provide/inject, Pinia, внешние сторы. **13 заметок**, тег `#vue/state`.

## С чего начать

- [[State Management Patterns]] — middle, stable
- [[Pinia]] — middle, stable
- [[Local State vs Provide, Inject vs Global]] — middle, stable
- [[State, Getters & Actions]] — middle, stable
- [[XState & State Machines]] — middle, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/state AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/state AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/state AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/state AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Legacy

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/state AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "legacy"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/state` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
