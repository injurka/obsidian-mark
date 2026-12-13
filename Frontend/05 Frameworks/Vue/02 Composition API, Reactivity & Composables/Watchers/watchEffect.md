---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/watchers
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# watchEffect

`watchEffect` в Vue 3 используется для выполнения немедленного эффекта, который автоматически повторно запускается при изменении зависимостей. Для реализации этого функционала относительно самописной `ref` из предыдущего примера, нам нужно добавить механизм отслеживания зависимостей и уведомления об изменениях.

Схема: как watchEffect сам собирает зависимости при каждом запуске.

```mermaid
flowchart TD
  A["watchEffect(fn)"] --> B["Немедленный первый запуск"]
  B --> C["activeEffect = fn"]
  C --> D["Чтение count.value"]
  D --> E["track: эффект в dep-множество"]
  E --> F["Запись count.value = 1"]
  F --> G["trigger: dep-эффекты в очередь"]
  G --> H["Повторный запуск fn"]
  H --> I["Зависимости собираются заново"]
  I --> J["Остановка: stop() или scope"]
```

## Пример реализации:

```typescript
type Ref<T> = {
  value: T;
};

type Effect = () => void;

let activeEffect: Effect | null = null;
const effectStack: Effect[] = [];
const targetMap = new WeakMap<Ref<any>, Map<string, Set<Effect>>>();

function track(target: Ref<any>, key: string) {
  if (activeEffect) {
    let depsMap = targetMap.get(target);
    if (!depsMap) {
      targetMap.set(target, (depsMap = new Map()));
    }
    let dep = depsMap.get(key);
    if (!dep) {
      depsMap.set(key, (dep = new Set()));
    }
    dep.add(activeEffect);
  }
}

function trigger(target: Ref<any>, key: string) {
  const depsMap = targetMap.get(target);
  if (depsMap) {
    const dep = depsMap.get(key);
    if (dep) {
      dep.forEach(effect => effect());
    }
  }
}

function ref<T>(value: T): Ref<T> {
  const wrapper: Ref<T> = {
    value
  };

  return new Proxy(wrapper, {
    get(target, key) {
      if (key === 'value') {
        track(target, 'value');
      }
      return target[key as keyof Ref<T>];
    },
    set(target, key, newValue) {
      if (key === 'value') {
        target[key as keyof Ref<T>] = newValue;
        trigger(target, 'value');
      }
      return true;
    }
  });
}

function watchEffect(effect: Effect) {
  const wrappedEffect = () => {
    try {
      activeEffect = effect;
      effectStack.push(effect);
      effect();
    } finally {
      effectStack.pop();
      activeEffect = effectStack[effectStack.length - 1] || null;
    }
  };
  wrappedEffect();
}

// Пример использования
const count = ref(0);

watchEffect(() => {
  console.log('Count changed:', count.value);
});

count.value = 1; // Вывод: Count changed: 1
count.value = 2; // Вывод: Count changed: 2
```

В этом примере:

1. Мы добавили глобальные переменные `activeEffect`, `effectStack` и `targetMap` для отслеживания активного эффекта и зависимостей.
2. Функция `track` добавляет текущий активный эффект в множество эффектов, связанных с конкретным свойством объекта.
3. Функция `trigger` запускает все эффекты, связанные с измененным свойством.
4. Функция `watchEffect` устанавливает переданный эффект как активный, выполняет его и восстанавливает предыдущий активный эффект после выполнения.


## Практика

**Упражнение.** Довести самописный `watchEffect` из заметки до рабочего прототипа: `stop()`, стек эффектов и пересборка зависимостей — 40 минут.

1. Возьмите код из заметки. Добавьте `stop()`: эффект должен удаляться из всех dep-множеств `targetMap`, а повторные мутации — не вызывать его.
2. Проверьте вложенность: внешний эффект читает `a`, внутренний — `b`. После запуска внутреннего изменение `a` обязано по-прежнему триггерить внешний — стек восстановил `activeEffect`.
3. Сделайте условную зависимость `flag ? a.value : b.value`. После переключения `flag` изменение `a` не должно перезапускать эффект: набор зависимостей собирается заново на каждом запуске.
4. Сравните с `watchEffect` из Vue на том же сценарии; добавьте `onCleanup` и убедитесь, что очистка вызывается перед каждым перезапуском и при `stop()`.

**Критерий готовности:**
- Вложенные эффекты: изменение `a` после запуска внутреннего эффекта всё ещё вызывает внешний.
- После `stop()` ни одна мутация не вызывает эффект; отброшенная условная зависимость не триггерит.

**Вопросы для самопроверки.**
1. Чем `watchEffect` отличается от `watch`?
   <details><summary>Ответ</summary>У `watchEffect` нет явного источника: зависимости собираются автоматически при выполнении, первый запуск немедленный (аналог `immediate`), а `oldValue` не передаётся.</details>
2. Зачем нужен `effectStack` и восстановление `activeEffect`?
   <details><summary>Ответ</summary>Эффекты могут запускать друг друга. Без стека внутренний эффект затёр бы активный, и внешний потерял бы подписки на значения, прочитанные после возврата из вложенного вызова.</details>
3. Что будет, если эффект мутирует значение, которое сам читает?
   <details><summary>Ответ</summary>Он триггерит сам себя. Очередь дедуплицирует запуск в рамках тика, но каждый новый прогон снова меняет зависимость — Vue сообщает о превышении числа рекурсивных обновлений. Запись в зависимость внутри `watchEffect` — источник бесконечного цикла.</details>

## Связанное

- [[watch]]
- [[Cleanup & onWatcherCleanup]]
- [[Reactivity in Depth]]
- [[watchPostEffect & watchSyncEffect]]
