---
type: moc
tags:
  - vue/moc
  - vue/async
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 03 Async UI & SSR

Suspense, SSR, стриминг, гидрация, islands, RSC. **9 заметок**, тег `#vue/async`.

## С чего начать

- [[Async UI & Hydration]] — senior, stable
- [[Server-Side Rendering (SSR)]] — senior, stable
- [[Suspense (Experimental)]] — senior, experimental
- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]] — senior, stable
- [[Islands Architecture (Vue)]] — senior, experimental

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/async AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/async AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/async AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/async AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Экспериментальное

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/async AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "experimental"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/async` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
