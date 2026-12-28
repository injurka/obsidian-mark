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

# Карта архитектуры (Architecture Map)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · packages](https://github.com/vuejs/core/tree/v3.5.47/packages).

Архитектура исходного кода Vue 3 построена на принципе монорепозитория, разбитого на независимые пакеты.

## Основные пакеты (Packages)

### 1. Ядро (Core)
- **`@vue/reactivity`**: Независимая система реактивности на основе Proxy. Можно использовать без остального Vue.
- **`@vue/runtime-core`**: Платформонезависимое ядро рантайма. Содержит логику компонентов, VDOM, алгоритм patch.
- **`@vue/runtime-dom`**: Браузерная реализация рантайма. Содержит манипуляции с реальным DOM (API браузера).

### 2. Компилятор (Compiler)
- **`@vue/compiler-core`**: Платформонезависимое ядро компилятора (Парсер, Трансформер, Генератор кода).
- **`@vue/compiler-dom`**: Браузерный компилятор шаблонов.
- **`@vue/compiler-sfc`**: Компилятор однофайловых компонентов (`.vue` файлов). Разбирает `<template>`, `<script>` и `<style>`.

### 3. Сборка (Entry points)
- **`vue`**: Главный пакет, объединяющий рантайм и компилятор в различные сборки (esm, cjs, global).
- **`@vue/server-renderer`**: Пакет для серверного рендеринга (SSR).

## Диаграмма зависимостей

Схема: зависимости пакетов монорепозитория — стрелка означает «зависит от».

```mermaid
flowchart TD
  vue["vue — входной пакет"]

  subgraph runtime["Рантайм"]
    rt_dom["@vue/runtime-dom"]
    rt_core["@vue/runtime-core"]
    rea["@vue/reactivity"]
  end

  subgraph compiler["Компилятор"]
    c_sfc["@vue/compiler-sfc"]
    c_dom["@vue/compiler-dom"]
    c_core["@vue/compiler-core"]
  end

  ssr["@vue/server-renderer"]

  vue --> rt_dom
  vue --> c_dom
  rt_dom --> rt_core
  rt_core --> rea
  ssr --> rt_core
  c_sfc --> c_dom
  c_dom --> c_core
```

*Компилятор и Рантайм разделены. В production-сборках (без встроенного компилятора) используется только пакет рантайма.*

## Связанное

- [[Vue Internals]]
