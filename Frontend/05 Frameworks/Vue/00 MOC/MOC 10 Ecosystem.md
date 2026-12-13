---
type: moc
tags:
  - vue/moc
  - vue/ecosystem
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 10 Ecosystem

Vite, Nuxt, VueUse, DevTools, TypeScript, документация, кроссплатформа. **18 заметок**, тег `#vue/ecosystem`.

## С чего начать

- [[Vite & Rolldown]] — middle, stable
- [[Nuxt 4 & 5]] — middle, stable
- [[VueUse (The Standard Library)]] — middle, stable
- [[TypeScript with Vue]] — middle, stable
- [[Vue DevTools (Standalone & Vite Plugin)]] — middle, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/ecosystem AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/ecosystem AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/ecosystem AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/ecosystem AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/ecosystem` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
