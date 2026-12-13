---
type: moc
tags:
  - vue/moc
  - vue/testing
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 08 Testing

Vitest, VTU, Testing Library, MSW, E2E, визуальные тесты. **9 заметок**, тег `#vue/testing`.

## С чего начать

- [[Testing Strategy]] — middle, stable
- [[Vitest]] — middle, stable
- [[Vue Test Utils (VTU)]] — middle, stable
- [[Vue Testing Library]] — middle, stable
- [[Mocking API (MSW)]] — middle, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/testing AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/testing AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/testing AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/testing AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/testing` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
