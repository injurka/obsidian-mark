---
type: moc
tags:
  - vue/moc
  - vue/architecture
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 09 Architecture

Слои, DI, плагины, FSD, микрофронтенды. **9 заметок**, тег `#vue/architecture`.

## С чего начать

- [[Application Architecture]] — senior, stable
- [[Dependency Injection (Provide, Inject Pattern)]] — senior, stable
- [[Plugin Architecture (Vue)]] — senior, stable
- [[Feature-Sliced Design (FSD) in Vue]] — senior, stable
- [[Micro-frontends with Vue]] — senior, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/architecture AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/architecture AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/architecture AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/architecture AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/architecture` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
