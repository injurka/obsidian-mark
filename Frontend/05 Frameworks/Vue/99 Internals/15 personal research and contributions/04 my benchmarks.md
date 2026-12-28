---
type: internal
tags:
  - vue/internals
  - vue/internals/research
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Бенчмарки ядра (Benchmarking Vue Internals)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · __tests__](https://github.com/vuejs/core/tree/v3.5.47/packages/reactivity/__tests__). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- Горячие пути (`reactivity`, `runtime-core`) требуют микро-бенчмарков: кроме `ops/sec` меряются аллокации и GC-паузы.
- Инструменты: `mitata`/Benchmark.js для throughput, Memory Profiler в DevTools, `v8-profiler` для JIT-деоптимизаций.
- Изоляция: setup эффекта — вне цикла замера, в возвращаемую функцию попадает только мутация (`counter.value++`).
- DCE-ловушка: TurboFan вырежет вычисления, если результат (`dummy`) не используется — бенчмарк покажет «бесконечную» скорость.
- Megamorphic IC: нельзя мешать в одном бенче `patch` для Text/Element/Component — V8 уйдёт в megamorphic, группы нужно разделять.
- Только prod-сборка (`__DEV__ = false`, `pnpm build vue -f global-runtime`): dev-флаги дают замедление в 10–20 раз.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[PR Branch] --> B(Compile Local Build)
    B --> C{Run Benchmarks}
    C -->|mitata / Benchmark.js| D[Ops / sec]
    C -->|Chrome DevTools| E[Memory Profiler]
    C -->|v8-profiler| F[JIT Deopts]

    D --> G{Compare with Main branch}
    E --> G
    F --> G
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/reactivity/__tests__`](https://github.com/vuejs/core/tree/v3.5.47/packages/reactivity/__tests__) (Юнит тесты с замером времени)
- `scripts/build.js` (Сборка с флагом `__DEV__ = false`)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Как мы пишем микро-бенчмарк для проверки скорости отслеживания зависимостей (track/trigger):

```typescript
// Используем библиотеку mitata (или аналог) для точных замеров в Node.js
import { run, bench, group } from 'mitata';
import { ref, effect } from '../packages/reactivity/src/index';

group('Reactivity: Ref Update', () => {
  bench('Update 1 Ref with 1 Effect', () => {
    // ВАЖНО: Мы изолируем только то, что хотим измерить.
    const counter = ref(0);
    let dummy;

    // Настраиваем эффект (не входит в цикл замеров)
    effect(() => {
      dummy = counter.value;
    });

    // Запускаем цикл мутаций
    return () => {
      counter.value++;
    };
  });
});

run();
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Dead Code Elimination (DCE)**: Если V8 поймет, что результат вычислений (`dummy`) нигде не используется, JIT-компилятор (TurboFan) может полностью вырезать (утилизировать) ваш код. Бенчмарк покажет бесконечную скорость. Мы должны "экспортировать" или использовать `dummy`.
- **Megamorphic IC (Inline Caching)**: Если тестировать функцию `patch` на VNode разных типов (например, чередуя текст и компоненты), V8 перейдет в Megamorphic режим. Тесты нужно разделять: "Patch Element", "Patch Component", "Patch Text".
- **Среда `__DEV__`**: Бенчмарки **строго запрещено** запускать на dev-сборках. `__DEV__` флаг во Vue включает массивные проверки типов, warning-логи и сбор стектрейсов, что замедляет код в 10-20 раз. Перед тестированием необходимо делать production-билд: `pnpm build vue -f global-runtime`.
