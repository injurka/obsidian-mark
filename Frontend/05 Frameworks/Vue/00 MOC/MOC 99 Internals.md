---
type: moc
tags:
  - vue/moc
  - vue/internals
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 99 Internals

Разбор исходников Vue: реактивность, рендерер, компилятор, SSR, Vapor. **160 заметок**, тег `#vue/internals`.

## С чего начать

- [[Vue Internals]] — internals, stable
- [[00 learning roadmap]] — internals, stable
- [[01 mental model]] — internals, stable
- [[03 architecture map]] — internals, stable
- [[00 reactivity architecture]] — internals, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/internals AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/internals AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/internals AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/internals AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/internals` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
