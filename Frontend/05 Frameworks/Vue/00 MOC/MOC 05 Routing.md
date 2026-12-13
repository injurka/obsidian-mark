---
type: moc
tags:
  - vue/moc
  - vue/router
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 05 Routing

Vue Router 5: маршруты, гарды, data loaders, файловый роутинг. **11 заметок**, тег `#vue/router`.

## С чего начать

- [[Vue Router 5]] — middle, stable
- [[Router Setup & createRouter]] — middle, stable
- [[Navigation Guards]] — middle, stable
- [[Data Loaders (Vue Router 4.4+)]] — middle, experimental
- [[Typed Routes (unplugin-vue-router)]] — middle, experimental

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/router AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/router AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/router AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/router AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Экспериментальное

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/router AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE status = "experimental"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/router` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
