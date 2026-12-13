---
type: moc
tags:
  - vue/moc
  - vue/performance
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 07 Performance

Компилятор, Vapor, виртуализация, профилирование, Web Vitals. **9 заметок**, тег `#vue/performance`.

## С чего начать

- [[Performance Optimization]] — senior, stable
- [[Compiler Optimizations & Static Hoisting]] — senior, stable
- [[Vapor Mode (No Virtual DOM)]] — senior, experimental
- [[Virtual Scrolling & Large Lists]] — senior, stable
- [[Vue DevTools Profiler & Web Vitals]] — senior, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/performance AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/performance AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/performance AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/performance AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Экспериментальное

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/performance AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "experimental"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/performance` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
