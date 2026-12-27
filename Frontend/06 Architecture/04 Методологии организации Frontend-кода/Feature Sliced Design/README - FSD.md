# Feature-Sliced Design — с чего начать

1. [[Обзор FSD]] — Pages First, слои и публичные границы.
2. [[Pages (FSD)]] — что держать в странице и когда выделять общий код.
3. [[Правило импортов]] · [[Cross Imports]] · [[Public API]] — разрешённые зависимости и исключения.
4. [[Миграция на FSD]] — переход по одному рабочему сценарию.
5. [[FEOD]] · [[Feature Folders]] — соседние подходы для сравнения.

Начни с `app`, `pages` и `shared`. Добавляй `widgets`, `features` и `entities`, когда есть явная ответственность и понятный контракт. Слой `processes` помечен устаревшим. [FSD Layers](https://feature-sliced.design/docs/reference/layers) · [Pages First](https://feature-sliced.design/docs/guides/migration/from-v2-0)
