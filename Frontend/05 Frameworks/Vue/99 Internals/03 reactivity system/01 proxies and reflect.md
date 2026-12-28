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

# Зачем ловушке Proxy нужен receiver

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · reactive.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts). Примеры показывают поведение этой версии.

## Чтение внутри пользовательского геттера

```js
import { reactive, watchSyncEffect } from 'vue'

const item = reactive({
  name: 'Рюкзак',
  volume: 24,
  get title() { return this.name + ', ' + this.volume + ' л' }
})
const stop = watchSyncEffect(() => console.log(item.title))
item.volume = 30
stop()
```

Результат — «Рюкзак, 24 л» и «Рюкзак, 30 л». Явно прочитано одно свойство `title`, но эффект реагирует и на поля, прочитанные внутри геттера. Для обычного объекта `Reflect.get(target, key, receiver)` сохраняет прокси в качестве `this` пользовательского геттера.

## В каком порядке собираются зависимости

Схема показывает очерёдность чтений внутри пользовательского геттера.

```mermaid
sequenceDiagram
  participant E as Эффект
  participant P as Прокси
  participant T as Геттер title
  participant D as Граф зависимостей
  E->>P: Чтение item.title
  P->>T: Reflect.get с receiver
  T->>P: this.name и this.volume
  P->>D: track внутренних полей
  T-->>P: Вернуть строку
  P->>D: track свойства title
  P-->>E: Вернуть строку
```

У `BaseReactiveHandler.get` служебные флаги, специальные методы массива и `hasOwnProperty` имеют ранние ветви. Для обычного поля сначала вычисляется результат `Reflect.get`. Затем ядро исключает служебные ключи и для изменяемого прокси вызывает `track`. Поэтому чтения внутри `title` регистрируются раньше самого `title`.

Для прокси вокруг ref есть отдельное правило выбора получателя. В `Reflect.get` используется `isRef(target) ? target : receiver`. В глубоком режиме вложенные объекты оборачиваются по мере чтения, а ref в обычном свойстве разворачивается через `value`.

## Что проверяет запись

В `MutableReactiveHandler.set` рассматриваются предыдущее значение, тип ключа и режим обёртки. Для обычной записи после успешного `Reflect.set` дополнительно проверяется `target === toRaw(receiver)`. Это позволяет не уведомлять ещё и прототип, когда собственное свойство появилось у наследника. Новый ключ идёт через `ADD`, изменение старого — через `SET` при различающихся значениях.

Если в свойстве уже был изменяемый ref и записано обычное значение, возможна ранняя запись в `oldValue.value`. Для целочисленного индекса массива действует другое правило.

[[ref vs reactive internals]] · [[base handlers]] · [[collection handlers]]

## Ссылки на исходный код

- [`packages/reactivity/src/reactive.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/reactive.ts)
- [`packages/reactivity/src/baseHandlers.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/baseHandlers.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
