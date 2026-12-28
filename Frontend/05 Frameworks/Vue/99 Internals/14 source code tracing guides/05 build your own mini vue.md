---
type: internal
tags:
  - vue/internals
  - vue/internals/tracing
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Создание своего Mini Vue

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · reactivity](https://github.com/vuejs/core/tree/v3.5.47/packages/reactivity). Листинги упрощены для разбора.

## 1. Концепция и Архитектура (Mental Model)
- Мини-Vue состоит из трёх подсистем: reactivity (`reactive`/`ref`/`effect`), runtime (`h`/`mount`/`patch`) и опционального compiler — каждая тестируется отдельно.
- Связка: `mountApp` оборачивает `component.render()` в `effect`, поэтому мутация стейта сама вызывает `patch(oldVnode, newVnode)`.
- `Dep` — `Set` подписчиков плюс глобальная `activeEffect`; `get` → `depend()`, `set` → `notify()`.
- Настоящий `patch` сложнее: keyed-children через LIS (O(n log n)) минимизирует вставки и перемещения узлов.
- Настоящий планировщик батчит: `dep.notify()` кладёт эффекты в `JobQueue` (`Set`), флаш — микротаской `Promise.resolve().then(flushJobs)`; 100 мутаций дают один рендер.
- Реактивность работает без DOM: пакет `reactivity` не зависит от `runtime-core`.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    State["reactive() / ref()"] --> Effect["effect(render)"]
    Effect --> VDOM_New[Generate New VNode]
    VDOM_New --> Patch["patch(oldVnode, newVnode)"]
    Patch --> Diff[Diffing Algorithm]
    Diff --> DOM[DOM API Updates]

    UserAction((User Click)) --> MutateState[Mutate State]
    MutateState --> State
```

## 3. Ссылки на исходный код (Source Code References)
- Эталонная структура: Репозиторий [vuejs/core](https://github.com/vuejs/core), в частности [`packages/reactivity`](https://github.com/vuejs/core/tree/v3.5.47/packages/reactivity) и [`packages/runtime-core/src/renderer.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/renderer.ts).
- Учебный аналог: Репозиторий `mini-vue` от сообщества (упрощенная модель).
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Сборка Mini Vue помещается в несколько десятков строк кода:

**Шаг 1: Микро-Реактивность**
```javascript
// Глобальная переменная для текущего эффекта
let activeEffect = null;

class Dep {
  constructor() { this.subscribers = new Set(); }
  depend() { if (activeEffect) this.subscribers.add(activeEffect); }
  notify() { this.subscribers.forEach(effect => effect()); }
}

function reactive(target) {
  const depsMap = new Map();
  return new Proxy(target, {
    get(obj, key) {
      if (!depsMap.has(key)) depsMap.set(key, new Dep());
      depsMap.get(key).depend(); // Сбор зависимостей
      return obj[key];
    },
    set(obj, key, value) {
      obj[key] = value;
      depsMap.get(key).notify(); // Вызов подписчиков
      return true;
    }
  });
}

function effect(fn) {
  activeEffect = fn;
  fn(); // Первый запуск: триггерит геттеры и собирает зависимости
  activeEffect = null;
}
```

**Шаг 2: VDOM и Монтирование**
```javascript
function h(tag, props, children) {
  return { tag, props, children }; // Упрощенный VNode
}

function mount(vnode, container) {
  const el = vnode.el = document.createElement(vnode.tag);
  // Обработка props и children... (пропущено для краткости)
  if (typeof vnode.children === 'string') el.textContent = vnode.children;
  container.appendChild(el);
}
```

**Шаг 3: Синхронизация (Сборка фреймворка)**
```javascript
function mountApp(component, container) {
  let isMounted = false;
  let oldVnode = null;

  // Главная магия: оборачиваем рендеринг в effect!
  effect(() => {
    if (!isMounted) {
      oldVnode = component.render();
      mount(oldVnode, container);
      isMounted = true;
    } else {
      const newVnode = component.render();
      patch(oldVnode, newVnode); // Запуск Diff алгоритма
      oldVnode = newVnode;
    }
  });
}

// Использование:
const state = reactive({ count: 0 });
const App = {
  render: () => h('div', null, `Count is: ${state.count}`)
};
mountApp(App, document.getElementById('app'));
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Сложность алгоритма Patch:** В реальном Vue алгоритм diffing'а гораздо сложнее. Он обрабатывает перемещение узлов с ключами (keyed children) с использованием алгоритма поиска наибольшей возрастающей подпоследовательности (Longest Increasing Subsequence, LIS), что минимизирует количество операций вставки/удаления в DOM до O(n log n).
- **Пакетная обработка (Batching):** В нашем `effect` изменение переменной сразу вызывает перерисовку синхронно. В реальном ядре Vue используется `Scheduler`. Когда мы вызываем `dep.notify()`, эффекты помещаются в `JobQueue` (`Set`), и запускаются асинхронно через `Promise.resolve().then(flushJobs)`. Это гарантирует, что если вы измените 100 переменных подряд, DOM обновится только один раз (NextTick).
- **Разделение фаз:** Vue 3 позволяет использовать систему реактивности вообще без DOM (например, для state management) благодаря строгой модульности.
