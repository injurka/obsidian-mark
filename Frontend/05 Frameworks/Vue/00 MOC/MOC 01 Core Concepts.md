---
type: moc
tags:
  - vue/moc
  - vue/core
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 01 Core Concepts

Ядро Vue: шаблоны, компоненты, SFC, жизненный цикл, рендер. **54 заметок**, тег `#vue/core`.

## С чего начать

- [[Essentials (Vue)]] — basic, stable
- [[Components (Vue)]] — middle, stable
- [[SFC]] — middle, stable
- [[Lifecycle Hooks]] — basic, stable
- [[Rendering Mechanism]] — middle, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/core AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/core AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/core AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/core AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Legacy

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/core AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "legacy"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/core` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
