---
type: moc
tags:
  - vue/moc
  - vue/reactivity
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 02 Reactivity

Реактивность, вотчеры, шаблонные рефы и композаблы. **27 заметок**, тег `#vue/reactivity`.

## С чего начать

- [[ref & shallowRef]] — basic, stable
- [[computed]] — basic, stable
- [[Reactivity in Depth]] — middle, stable
- [[Reactivity System]] — middle, stable
- [[watch]] — middle, stable
- [[Composables (Vue Core)]] — middle, stable
- [[useTemplateRef]] — middle, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/reactivity AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/reactivity AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/reactivity AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/reactivity AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/reactivity` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
