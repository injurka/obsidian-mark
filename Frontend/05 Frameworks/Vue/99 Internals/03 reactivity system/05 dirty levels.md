---
type: internal
tags:
  - vue/internals
  - vue/internals/reactivity
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Dirty Levels (Проверка «грязности» эффекта)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

> [!warning] Vue 3.5 сменила механизм
> До 3.4 включительно у `ReactiveEffect` было поле `dirtyLevel` с enum `DirtyLevels` (`NotDirty`, `QueryingDirty`, `MaybeDirty`, `Dirty`). В 3.5 поле и enum удалены: состояние эффекта — битовая маска `EffectFlags`, а «грязность» вычисляется лениво через версии зависимостей. Ниже — актуальный код 3.5.47; старый enum остался только в истории.

## 1. Концепция и Архитектура (Mental Model)

- **`EffectFlags`** — битовая маска на каждом `Subscriber`: `ACTIVE`, `RUNNING`, `TRACKING`, `NOTIFIED`, `DIRTY`, `ALLOW_RECURSE`, `PAUSED`, `EVALUATED`. Один `number` вместо набора boolean-полей.
- **`Dep.version`** инкрементируется при каждом `trigger()`; `Link` хранит версию зависимости на момент последнего чтения. `isDirty(sub)` обходит связный список `deps` и сравнивает `link.dep.version !== link.version` — без подъёма по графу и без scheduler-очереди.
- **`computed` проверяется лениво:** если зависимость — computed, `isDirty` вызывает `refreshComputed()` и повторно сверяет версию. Если значение не изменилось, `dep.version` не растёт, и рендер-эффект остаётся чистым.
- **`refreshComputed`** сначала использует `globalVersion` (глобальный счётчик изменений): если с прошлого пересчёта ничего не менялось, вычисление пропускается целиком. Дополнительно проверяется `EffectFlags.EVALUATED`.
- **`notify()`** ставит `NOTIFIED`, уважает `RUNNING`/`ALLOW_RECURSE` (защита от рекурсии) и только затем вызывает `scheduler` — планировщик не получает повторных задач на один эффект.
- **Легаси-совместимость:** `isDirty` дополнительно читает `sub._dirty` — этот флаг вручную выставляют внешние библиотеки (например, тестовый модуль Pinia).

## 2. Визуализация (Mermaid)

Схема: путь от изменения зависимости до решения «рендерить или пропустить» в Vue 3.5.

```mermaid
flowchart TD
    A["trigger(): dep.version++"] --> B["notify() подписчиков"]
    B --> C{"flags &amp; NOTIFIED?"}
    C -- "да" --> D["выход: уже в очереди"]
    C -- "нет" --> E["scheduler(): задача в очередь"]
    E --> F["isDirty(sub)"]
    F --> G{"link.dep.version<br/>!= link.version?"}
    G -- "нет" --> H["эффект чистый: render пропущен"]
    G -- "да, dep.computed" --> I["refreshComputed()"]
    I --> J{"значение изменилось?"}
    J -- "нет" --> H
    J -- "да" --> K["render / пересчёт"]
```

## 3. Ссылки на исходный код

- `packages/reactivity/src/effect.ts` — `EffectFlags`, `isDirty`, `refreshComputed`, `ReactiveEffect.notify`
- `packages/reactivity/src/dep.ts` — `Dep.version`, `notify`, `Link`
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

```typescript
// packages/reactivity/src/effect.ts (3.5.47, сокращено)
export enum EffectFlags {
  ACTIVE = 1 << 0,
  RUNNING = 1 << 1,
  TRACKING = 1 << 2,
  NOTIFIED = 1 << 3,
  DIRTY = 1 << 4,
  ALLOW_RECURSE = 1 << 5,
  PAUSED = 1 << 6,
  EVALUATED = 1 << 7,
}

function isDirty(sub: Subscriber): boolean {
  for (let link = sub.deps; link; link = link.nextDep) {
    if (
      link.dep.version !== link.version ||
      (link.dep.computed &&
        (refreshComputed(link.dep.computed) ||
          link.dep.version !== link.version))
    ) {
      return true
    }
  }
  // совместимость: флаг выставляют вручную внешние библиотеки
  if (sub._dirty) return true
  return false
}

function refreshComputed(computed: ComputedRefImpl): undefined {
  if (computed.flags & EffectFlags.TRACKING && !(computed.flags & EffectFlags.DIRTY)) {
    return
  }
  computed.flags &= ~EffectFlags.DIRTY

  // быстрый выход: глобальных изменений не было
  if (computed.globalVersion === globalVersion) return
  computed.globalVersion = globalVersion

  if (
    !computed.isSSR &&
    computed.flags & EffectFlags.EVALUATED &&
    ((!computed.deps && !(computed as any)._dirty) || !isDirty(computed))
  ) {
    return
  }
  // ...запуск effect.run() и обновление computed.dep.version
}
```

`notify()` у эффекта:

```typescript
notify(): void {
  if (this.flags & EffectFlags.RUNNING && !(this.flags & EffectFlags.ALLOW_RECURSE)) {
    return // эффект уже выполняется: защита от рекурсии
  }
  if (!(this.flags & EffectFlags.NOTIFIED)) {
    this.flags |= EffectFlags.NOTIFIED
    this.scheduler?.() // постановка в очередь планировщика
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Нет «состояния проверки»:** в 3.4 `QueryingDirty` защищал от повторного входа при обходе цепочки computed. В 3.5 эту роль выполняют `RUNNING` + `ALLOW_RECURSE`, а сам обход — итерация по `Link`-списку без рекурсии по графу.
- **`globalVersion` — самый дешёвый bailout:** если между пересчётами не было ни одного `trigger`, computed не вызывает getter вообще. Это особенно важно в SSR, где у computed может не быть подписчика.
- **`EVALUATED`** отличает «ещё ни разу не считали» от «посчитали и результат чист»: без него computed без зависимостей пересчитывался бы при каждом обращении.
- **`_dirty` — не публичный API:** он существует только для тестов Pinia; в своём коде полагаться на него нельзя.
- **Версии, а не флаги:** `dep.version` монотонна, поэтому проверка «изменилось ли» не требует сброса состояния у каждого подписчика — достаточно сравнить два числа.

## Историческая справка: как было до 3.5

```typescript
// Vue 3.4: packages/reactivity/src/constants.ts
export enum DirtyLevels {
  NotDirty = 0,
  QueryingDirty = 1,
  MaybeDirty = 2,
  Dirty = 3,
}
```

`ReactiveEffect.dirtyLevel` поднимался в `trigger()`, а `computed` триггерил подписчиков уровнем `MaybeDirty`, чтобы рендер-эффект сам решил, нужен ли пересчёт (`MaybeDirty` → `NotDirty`, если значение не изменилось). В 3.5 этот механизм заменён на `EffectFlags` + версии зависимостей; поведение снаружи не изменилось, но пропали лишние проходы по цепочке и поле `dirtyLevel`.
