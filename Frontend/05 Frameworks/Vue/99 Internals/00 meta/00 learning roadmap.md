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

# Дорожная карта изучения исходного кода Vue (Learning Roadmap)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · index.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/vue/src/index.ts). Начните с экспорта Vue и проследите импорт до runtime-dom.

Этот документ описывает рекомендуемую последовательность изучения внутренних механизмов Vue.js.

Схема: порядок изучения — четыре этапа с подшагами и возвратом на второй, более глубокий проход.

```mermaid
flowchart TD
  A["Старт: читаем vuejs/core"] --> B["1. Реактивность"]
  B --> B1["Proxy и Reflect"]
  B1 --> B2["track и trigger"]
  B2 --> B3["ref, reactive, computed, watch"]
  B3 --> C["2. Virtual DOM и рендеринг"]
  C --> C1["Структура VNode"]
  C1 --> C2["Mount и Patch"]
  C2 --> C3["Diff списков"]
  C3 --> D["3. Компилятор"]
  D --> D1["Парсинг шаблона в AST"]
  D1 --> D2["Трансформация и hoistStatic"]
  D2 --> D3["Codegen в render-функцию"]
  D3 --> E["4. Компоненты"]
  E --> E1["Жизненный цикл"]
  E1 --> E2["setup и Composition API"]
  E2 --> E3["Пропсы, слоты, события"]
  E3 -.->|"второй проход: глубже"| B
```

## 1. Реактивность (Reactivity System)
- [ ] Изучение концепции Proxy и Reflect.
- [ ] Как работают `track` и `trigger`.
- [ ] Реализация `ref`, `reactive`, `computed` и `watch`.

## 2. Виртуальный DOM и Рендеринг (Virtual DOM & Rendering)
- [ ] Структура VNode (виртуального узла).
- [ ] Процесс монтирования (Mounting) и обновления (Patching).
- [ ] Алгоритм Diff (сравнение списков).

## 3. Компилятор (Compiler)
- [ ] Парсинг шаблона в AST (Abstract Syntax Tree).
- [ ] Трансформация AST (оптимизации, hoistStatic).
- [ ] Генерация кода (Code Generation) в render-функции.

## 4. Компоненты (Components)
- [ ] Жизненный цикл компонента.
- [ ] Setup функция и Composition API.
- [ ] Обработка пропсов, слотов и событий.

## Связанное

- [[Vue Internals]]
