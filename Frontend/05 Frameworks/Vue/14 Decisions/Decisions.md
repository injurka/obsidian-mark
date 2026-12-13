---
type: moc
tags:
  - vue/moc
  - vue/decision
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
aliases:
  - MOC Decisions
---

# Decisions: решения по стеку Vue

Индекс decision-заметок: каждая фиксирует выбор между вариантами, критерии, стоимость и условия, при которых вариант не подходит. Цель — не «правильный ответ вообще», а прослеживаемое решение под конкретный проект.

> [!info] Актуально на декабрь 2026: Vue 3.5.47, Nuxt 4.7.1, Pinia 4.1.0, TanStack Query 5.108.7, Pinia Colada 2.0.3. Версии внутри заметок указаны явно.

Схема: пять архитектурных решений образуют цепочку — платформа определяет режим рендера, режим влияет на стиль API и состояние, состояние решает, нужен ли кэш серверных данных. Остальные пять решений — инструменты внутри этого каркаса; связи показывают, от чего каждый зависит.

```mermaid
flowchart TD
  P["1. Платформа:<br/>Vite SPA или Nuxt"] --> R["2. Режим рендера:<br/>SPA, SSR, SSG, ISR"]
  R --> A["3. Стиль API:<br/>Composition или Options"]
  A --> S["4. Состояние:<br/>ref, provide, Pinia"]
  S --> D["5. Данные:<br/>fetch, TanStack, Colada"]
  P --> T1["Auto-import<br/>или явные импорты"]
  P --> T2["UI и стили"]
  T2 --> T3["UI kit, headless,<br/>copy-paste"]
  T2 --> T4["Scoped CSS, Modules,<br/>Tailwind"]
  A --> T5["Vitest VTU<br/>или Testing Library"]
  A --> T6["Vapor или VDOM<br/>(3.6 RC)"]
```

## Архитектура стека

| Решение | Вопрос | Ключевой критерий | Уровень |
|---|---|---|---|
| [[Vite SPA vs Nuxt]] | кто рендерит первый HTML и где живут секреты | нужен ли контент в исходном HTML | senior |
| [[SPA vs SSR vs SSG vs ISR]] | когда создаётся HTML | персонализация и частота обновления | senior |
| [[Composition API vs Options API]] | в какой форме писать компоненты | типизация и переиспользование логики | senior |
| [[Pinia vs Composables vs Provide Inject]] | как далеко видно состояние | область жизни состояния и SSR | senior |
| [[TanStack Query vs Pinia Colada vs fetch]] | кто владеет серверным состоянием | сколько экранов делят одни данные | senior |

## Инструменты и слой UI

| Решение | Вопрос | Ключевой критерий | Уровень |
|---|---|---|---|
| [[Auto-import vs явные импорты]] | скрывать ли импорты за плагином | явность зависимостей и типы | senior |
| [[Scoped CSS vs CSS Modules vs Tailwind vs CSS-in-JS]] | где граница изоляции стилей | владение стилями и предсказуемость каскада | senior |
| [[UI kit vs headless vs copy-paste]] | чей дизайн и чья доступность | владение стилями и сроки | senior |
| [[Vapor Mode vs VDOM]] | пробовать ли Vapor в продакшене | статус API: 3.6 RC, не stable | senior |
| [[Vitest VTU vs Testing Library]] | что считать контрактом компонента | поведение против внутренностей | senior |

## Порядок чтения

- **Новый проект.** [[Vite SPA vs Nuxt]] → [[SPA vs SSR vs SSG vs ISR]] → [[Pinia vs Composables vs Provide Inject]] → [[TanStack Query vs Pinia Colada vs fetch]].
- **Легаси на Vue 3.** [[Composition API vs Options API]] → [[Pinia vs Composables vs Provide Inject]] → [[Vitest VTU vs Testing Library]].
- **Миграция с Vue 2.** [[Composition API vs Options API]] → [[Vite SPA vs Nuxt]] (если нужен SSR) → [[Auto-import vs явные импорты]].
- **Дизайн-система.** [[UI kit vs headless vs copy-paste]] → [[Scoped CSS vs CSS Modules vs Tailwind vs CSS-in-JS]].
- **Производительность.** [[SPA vs SSR vs SSG vs ISR]] → [[Vapor Mode vs VDOM]].
- **Ревью архитектуры.** Все архитектурные решения по порядку: они должны быть совместимы между собой.

## Как принимать решение

1. Сформулировать ограничение, а не желание: «нужен первый экран с ценой для индексации», а не «хотим Nuxt».
2. Проверить, не решено ли это уровнем ниже: часто «нужен SSR» — это «нужен OG-тег», и хватает пререндера одной страницы.
3. Выписать стоимость: инфраструктура, on-call, гидрация, обучение. Если стоимость не сформулирована, решение не принято.
4. Зафиксировать условие пересмотра: «если доля публичных страниц превысит N» или «если TTFB SSR-страниц выйдет за бюджет».
5. Записать дату проверки: версии меняются, критерии устаревают.

## Антипаттерны

- **Pinia как кэш серверных данных.** Нет `staleTime`, инвалидации по ключу и дедупликации; получается ручной кэш с багами.
- **SSR ради всего приложения.** Админка за логином платит за сервер, гидрацию и on-call без выгоды.
- **Colada без Pinia.** Библиотека тянет ESM-only Pinia 4 ради кэша — лишний слой, если стек не на Pinia.
- **Composable-синглтон в SSR.** Модульный `ref` живёт дольше запроса и переносит данные между пользователями.
- **Options API в новых компонентах.** Не поддерживается в Vapor (3.6 RC) и хуже минифицируется.
- **ISR для персонализированных страниц.** Кэш по URL отдаёт чужую корзину или имя.

## Все decision-заметки

```dataview
TABLE level AS "Уровень", verified AS "Проверено", file.folder AS "Папка"
FROM #vue/decision AND -#vue/moc
SORT file.name ASC
```

## Связанное

- [[00 MOC]] — карта всей базы.
- [[SCHEMA]] — обязательные поля frontmatter.
- [[TAXONOMY]] — теги, включая `vue/decision`.
- [[Application Architecture]] — слои и границы приложения.
- [[State Management Patterns]] — паттерны состояния, на которые опираются решения.
