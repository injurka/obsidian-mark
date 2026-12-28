---
type: internal
tags:
  - vue/internals
  - vue/internals/meta
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Индекс RFC и Pull Requests (RFC & PRs Index)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · CHANGELOG.md](https://github.com/vuejs/core/blob/v3.5.47/CHANGELOG.md). Сверяйте предложение из RFC с изменениями, вошедшими в релиз.

Список важных исторических документов и обсуждений, объясняющих архитектурные решения Vue.

Схема: путь идеи — от RFC и обсуждения через PR и проверки до minor-релиза, с ветками отклонения и мелких правок.

```mermaid
flowchart TD
  A["Идея или проблема"] --> B["RFC PR в vuejs/rfcs"]
  A -->|"мелкая правка"| G["PR в vuejs/core"]
  B --> C["Обсуждение сообществом"]
  C --> D{"Консенсус есть?"}
  D -->|"нет"| E["Отклонено или переработано"]
  E --> B
  D -->|"да"| F["RFC принят"]
  F --> G
  G --> H["Review и CI"]
  H --> I{"Проверки зелёные?"}
  I -->|"нет"| G
  I -->|"да"| J["Merge в main"]
  J --> K["Minor-релиз"]
  K --> L["Документация и миграция"]
```

## Vue RFCs (Request for Comments)
Официальный репозиторий с обсуждением новых фич: [vuejs/rfcs](https://github.com/vuejs/rfcs)

### Ключевые RFC:
- **[RFC-0042] Composition API**: Описание мотивации перехода к Composition API и его дизайна.
- **[RFC-0013] Teleport**: Предложение компонента `<Teleport>` для рендеринга элементов вне текущего дерева DOM.
- **[RFC-0027] Custom Elements Interop**: Изменения в интеграции с Web Components.
- **[RFC-0040] Script Setup**: Дизайн синтаксиса `<script setup>` для улучшения эргономики Composition API в SFC.

## Важные Pull Requests и коммиты
*(Сюда можно добавлять ссылки на конкретные PR из основного репозитория, где были реализованы ключевые алгоритмы или оптимизации, например, внедрение быстрого алгоритма Diff)*.

## Связанное

- [[Vue Internals]]
