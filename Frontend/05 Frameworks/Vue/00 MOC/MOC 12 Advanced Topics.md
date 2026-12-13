---
type: moc
tags:
  - vue/moc
  - vue/advanced
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# MOC: 12 Advanced Topics

a11y, i18n, auth, формы, безопасность, PWA, workers, realtime, Web Components. **11 заметок**, тег `#vue/advanced`.

## С чего начать

- [[Advanced Topics]] — senior, stable
- [[Security: XSS, CSRF & CSP]] — senior, stable
- [[Authentication & Authorization]] — senior, stable
- [[Forms & Validation (VeeValidate, FormKit, Zod)]] — senior, stable
- [[Accessibility (a11y) & vue-a11y]] — senior, stable

## Все заметки раздела

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/advanced AND -#vue/moc AND -#vue/decision AND -#vue/practice
SORT level ASC, file.name ASC
```

## По уровням

### Basic

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/advanced AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "basic"
SORT level ASC, file.name ASC
```

### Middle

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/advanced AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "middle"
SORT level ASC, file.name ASC
```

### Senior

```dataview
TABLE level AS "Уровень", status AS "Статус", verified AS "Проверено"
FROM #vue/advanced AND -#vue/moc AND -#vue/decision AND -#vue/practice
WHERE level = "senior"
SORT level ASC, file.name ASC
```

## Как поддерживать

- Новая заметка получает тег `#vue/advanced` и дату в `verified`.
- Если тема перестала быть экспериментальной — поменяй `status` и обнови [[SCHEMA]]-запросы.
- Ссылки на канон — в [[Canonical Map]].

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[TAXONOMY]]
