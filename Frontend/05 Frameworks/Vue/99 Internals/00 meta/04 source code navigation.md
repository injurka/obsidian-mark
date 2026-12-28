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

# Навигация по исходному коду (Source Code Navigation)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · packages](https://github.com/vuejs/core/tree/v3.5.47/packages).

Памятка по тому, где искать реализацию ключевых механизмов в репозитории `vuejs/core`.

Схема: маршрут поиска — от вопроса к пакету и конкретному файлу с ключевыми символами.

```mermaid
flowchart TD
  Q{"Что ищем?"}
  Q --> R["Реактивность"]
  R --> R1["packages/reactivity/src<br/>reactive.ts, ref.ts, effect.ts"]
  R1 --> R2["track, trigger, ReactiveEffect"]
  Q --> V["Виртуальный DOM"]
  V --> V1["packages/runtime-core/src<br/>renderer.ts, vnode.ts"]
  V1 --> V2["patch, diff, createVNode"]
  Q --> K["Компоненты"]
  K --> K1["component.ts<br/>инстанс и setup"]
  K1 --> K2["apiLifecycle.ts<br/>onMounted и другие хуки"]
  Q --> C["Компилятор"]
  C --> C1["packages/compiler-core/src<br/>parser.ts, transform.ts, codegen.ts"]
```

## Где искать:

- **Реактивность**: [`packages/reactivity/src`](https://github.com/vuejs/core/tree/v3.5.47/packages/reactivity/src)
  - `reactive.ts`, `ref.ts` — создание реактивных объектов.
  - `effect.ts` — логика `track` и `trigger`, а также класс `ReactiveEffect`.

- **Виртуальный DOM и Рендеринг**: [`packages/runtime-core/src`](https://github.com/vuejs/core/tree/v3.5.47/packages/runtime-core/src)
  - `renderer.ts` — самая большая часть кода. Здесь находится функция `render`, функция `patch` и алгоритм сравнения (Diff algorithm).
  - `vnode.ts` — создание и структура VNode (`createVNode`).

- **Компоненты**: [`packages/runtime-core/src`](https://github.com/vuejs/core/tree/v3.5.47/packages/runtime-core/src)
  - `component.ts` — создание инстанса компонента, вызов `setup()`.
  - `apiLifecycle.ts` — хуки жизненного цикла (`onMounted` и др.).

- **Компилятор**: [`packages/compiler-core/src`](https://github.com/vuejs/core/tree/v3.5.47/packages/compiler-core/src)
  - `parse.ts` — парсинг строки шаблона в AST.
  - `transform.ts` — оптимизация и преобразование AST.
  - `codegen.ts` — генерация JavaScript кода render-функции из AST.

## Связанное

- [[Vue Internals]]
