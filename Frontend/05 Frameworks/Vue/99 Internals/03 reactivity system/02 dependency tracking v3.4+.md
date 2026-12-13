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

# Dependency Tracking (Vue 3.4+)

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Здесь — устройство исходников и ссылки на код.

## 1. Концепция и Архитектура (Mental Model)

- **До 3.4:** `Dep.subs: Set<ReactiveEffect>` + `effect.deps: Dep[]`; каждый прогон — очистка старых Set'ов и сбор новых.
- **С 3.4 единый узел `Link { sub, dep, prevDep, nextDep, prevSub, nextSub, version }`** — он же элемент двух двусвязных списков.
- **`track(dep)`:** если `dep.activeLink === undefined || activeLink.sub !== activeSub` — создаётся `Link`, иначе переиспользуется (`link.version = dep.version`).
- **Ленивая очистка:** старые `Link` не удаляются сразу, а переживают прогон; не подтверждённые за прогон открепляются (prune) — аллокаций почти нет.
- **O(1) на вставку и удаление** за счёт перекидывания указателей, без `Set.clear()` и итераторов.
- **`trackOpBit`** (побитовое отслеживание рекурсивных эффектов до 3.4) заменён на `dirtyLevel` + версии.

## 2. Визуализация (Mermaid)

```mermaid
classDiagram
    class ReactiveEffect {
        +Link deps
        +Link depsTail
        +number dirtyLevel
        +run()
    }
    class Dep {
        +Link subs
        +Link subsTail
        +number version
        +track()
        +trigger()
    }
    class Link {
        +ReactiveEffect sub
        +Dep dep
        +Link nextDep
        +Link prevDep
        +Link nextSub
        +Link prevSub
        +number version
    }

    ReactiveEffect "1" *-- "many" Link : owns via prevDep/nextDep
    Dep "1" *-- "many" Link : owns via prevSub/nextSub
```

*Диаграмма классов:* Каждое чтение реактивного свойства создает структуру `Link`, которая вшита одновременно в два двусвязных списка (горизонтально для `Dep`, вертикально для `ReactiveEffect`).

## 3. Ссылки на исходный код
- `packages/reactivity/src/dep.ts` — Структура списка и ссылки.
- `packages/reactivity/src/effect.ts` — Алгоритмы обхода и синхронизации (prepare/cleanup).
- Канон темы: [[Reactivity in Depth]]

## 4. Разбор реализации (Code Deep Dive)

Вместо `Sets`, теперь у нас есть класс (в рантайме это просто объект-узла, чтобы JS-движкам было легко создавать Hidden Classes).

```typescript
// packages/reactivity/src/dep.ts

// Узел, соединяющий Эффект и Зависимость
export class Link {
  // Pointers для двусвязного списка внутри ReactiveEffect (все Dep, которые читает Эффект)
  prevDep?: Link
  nextDep?: Link

  // Pointers для двусвязного списка внутри Dep (все Эффекты, подписанные на этот Dep)
  prevSub?: Link
  nextSub?: Link

  constructor(
    public sub: Subscriber, // Эффект
    public dep: Dep         // Источник данных
  ) {}
}

export function track(dep: Dep) {
  if (activeSub) {
    let link = dep.activeLink
    if (link === undefined || link.sub !== activeSub) {
      // Создаем новую связь только если её не существовало!
      link = new Link(activeSub, dep)
      // Встраиваем link в списки... (O(1) операция добавления)
      activeSub.depsTail.nextDep = link
      // ...
    } else {
      // Переиспользуем старый линк (спасаем GC!)
      link.version = dep.version
    }
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Отказ от Set и массивов:** Операции с `Set` (например, `Set.prototype.clear()`, добавление/удаление) в V8 медленнее, чем простое перекидывание указателей (pointer manipulation) в объектах. Двусвязный список позволяет удалять и добавлять связи за **O(1)** без аллокации новой памяти.
- **Побитовые флаги (Bitwise operations):** До 3.4 Vue активно использовал побитовые операции (`trackOpBit`) для отслеживания рекурсивных эффектов. Новая модель с `dirtyLevels` (см. следующую заметку) оказалась более элегантной и масштабируемой.
- **Отложенная очистка (Lazy Cleanup):** Во время вызова `effect.run()`, старые ссылки помечаются как "ожидающие" (через свойство версии/флагов). Если в процессе рендеринга мы снова обратились к этому `Dep`, ссылка "оживает". Те ссылки, которые не ожили к концу рендеринга, аккуратно открепляются от списков (pruned), и движок сам собирает их как мусор.
