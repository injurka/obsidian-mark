---
type: moc
tags:
  - vue/moc
  - vue/styling
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 06 Styling & UI

Scoped-стили, Tailwind, transitions, UI-библиотеки. **14 заметок**, тег `#vue/styling`.

## С чего начать

- [[Accessibility (Vue)]] — basic, stable

- [[CSS Features (Scoped, Modules, :deep, :slotted)]] — middle, stable
- [[Tailwind CSS & UnoCSS]] — middle, stable
- [[Transitions & TransitionGroup]] — middle, stable
- [[Component Libraries]] — middle, stable
- [[Reka UI (formerly Radix Vue)]] — middle, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/styling AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/styling AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/styling AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/styling AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/styling` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
