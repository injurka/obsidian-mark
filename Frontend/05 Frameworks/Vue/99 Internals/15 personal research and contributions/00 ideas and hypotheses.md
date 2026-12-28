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

# Идеи и гипотезы (Research Ideas & Hypotheses)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · effect.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Гипотеза: кодировать подписку эффекта на dep битом в маске, а не `Set`-ом — до 30 уровней вложенности (V8 Smi: 31 бит, 1 знаковый).
- Поля dep: `w` (wasTracked — собран в текущем цикле) и `n` (newlyTracked); проверка `!(dep.w & trackOpBit)`, установка `dep.w |= trackOpBit`, `dep.n |= trackOpBit`.
- `trackOpBit` сдвигается как `1 << ++effectTrackDepth` при входе во вложенный эффект; при глубине > 30 нужен fallback на классическую очистку массивами/сетами.
- Форму `{ w: 0, n: 0 }` инициализируем целиком, чтобы V8 держал один Hidden Class и не уходил в Dictionary Mode.
- Цель — убрать аллокации на teardown `Set` при частых ре-рендерах (например, `v-for`).

## 2. Визуализация (Mermaid)
```mermaid
stateDiagram-v2
    state "Component Render" as render
    state "Track (Bitwise)" as track
    state "Trigger (Bitwise)" as trigger
    state "Effect Scheduler" as scheduler

    render --> track: Get property
    track --> track: depsMap |= (1 << depId) (No allocation!)
    track --> render

    state "Data Mutation" as mutation {
        trigger
    }

    mutation --> trigger: Set property
    trigger --> scheduler: if (effectMask & (1 << depId)) enqueue()
    scheduler --> render: flushJobs()
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts) (Система битовых масок для отслеживания `trackOpBit`)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts) (Структуры `Dep`)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Упрощенная модель того, как мы тестируем побитовые операции для трекинга зависимостей:

```typescript
// Глобальный счетчик уровней вложенности эффектов (до 30 в V8)
let effectTrackDepth = 0;
let trackOpBit = 1;

export function track(target: object, type: TrackOpTypes, key: unknown) {
  if (activeEffect) {
    let depsMap = targetMap.get(target);
    if (!depsMap) {
      targetMap.set(target, (depsMap = new Map()));
    }
    let dep = depsMap.get(key);
    if (!dep) {
      depsMap.set(key, (dep = createDep()));
    }

    // БЫЛО: dep.add(activeEffect); activeEffect.deps.push(dep);
    // ГИПОТЕЗА (подобно Vue 3.4+):
    if (!(dep.w & trackOpBit)) {
      dep.w |= trackOpBit; // Помечаем зависимость как собранную в текущем цикле
      dep.n |= trackOpBit; // Новая зависимость (new)
    }
  }
}
```
**Комментарий**: Мы заменяем дорогие операции вставки в `Set` на `|=` (OR) и проверку на `&` (AND). Переменная `trackOpBit` сдвигается на `1 << ++effectTrackDepth` при вложенных эффектах.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Ограничение в 30 бит**: В JS побитовые операции работают с 32-битными целыми числами, причем 1 бит знаковый. V8 оптимизирует числа до 31 бита (Smi). Если глубина вложенности эффектов `> 30`, мы вынуждены фоллбечиться на классическую очистку через массивы/сеты.
- **Мономорфные структуры**: Инициализация `dep` как объекта `{ w: 0, n: 0 }` помогает V8 создать один Hidden Class. Добавление новых полей в рантайме убило бы эту оптимизацию (переход в Dictionary Mode).
