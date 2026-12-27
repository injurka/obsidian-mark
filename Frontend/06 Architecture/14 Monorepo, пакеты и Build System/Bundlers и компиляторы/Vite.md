# Vite

Vite предоставляет dev-сервер с обновлением модулей (HMR) и команду сборки артефактов. В Vite 8 production-сборка и оптимизация зависимостей используют Rolldown, а часть задач трансформации выполняют инструменты Oxc. Связка esbuild для оптимизации зависимостей и Rollup для production встречается в проектах на Vite 7 и более ранних версиях. [Что изменилось в Vite 8](https://vite.dev/guide/migration#rolldown)

## Границы сборки

```mermaid
flowchart LR
    Source["Vue SFC, TS и CSS"] --> Dev["Dev server · трансформация и HMR"]
    Source --> Build["Production build · Rolldown"]
    Source --> Types["vue-tsc или tsc · проверка типов"]
    Build --> Preview["Проверка артефакта на preview"]
    Preview --> Delivery["Публикация статики или сборки SSR"]
```

- **Разработка.** Dev-сервер обрабатывает исходные модули по запросу и обновляет затронутые части графа. Сторонние зависимости оптимизируются для dev.
- **Production.** Сборщик строит чанки по графу проекта, обрабатывает CSS и формирует ссылки на ресурсы. Проверь динамические импорты, прямое открытие маршрута, базовый URL и устаревшие вкладки после деплоя.
- **Типы и совместимость.** Транспиляция убирает TypeScript-синтаксис. Проверка типов выполняется отдельной задачей. Выбери `build.target` под браузеры продукта и отдельно проверь используемые Web API.
- **Миграция.** Сверь совместимость плагинов, CommonJS-зависимостей и настроек чанкинга. Для Vite 8 актуальна конфигурация `build.rolldownOptions`. Включи production smoke в CI.

[Vite Getting Started](https://vite.dev/guide/) · [Build Options](https://vite.dev/config/build-options)

[[Build Architecture]] · [[Chunking Strategy]] · [[Environment Variables]] · [[Cache Invalidation (Статика и CDN)]]
