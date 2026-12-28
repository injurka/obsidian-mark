---
type: internal
tags:
  - vue/internals
  - vue/internals/compiler
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Compiler Optimizations & Static Hoisting]]"
---

# Статический анализ и Хоистинг (Static Hoisting)

> Версия исходников · [Vue 3.5.47 · cacheStatic.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/cacheStatic.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Compiler Optimizations & Static Hoisting]].
> Здесь — устройство `@vue/compiler-core` и ссылки на исходники.

## Почему в одном шаблоне есть и _hoisted, и _cache

```html
<article class="card"><span>Цена</span><strong>{{ price }}</strong></article>
```

У корня неизменен объект атрибутов. У подписи `span` целиком неизменно содержимое. У `strong` меняется текст. Компилятор может оптимизировать эти три случая по-разному.

Схема распределения работы между тремя частями шаблона.

```mermaid
flowchart TD
  A["article"] --> B["class card · вынесенный объект"]
  A --> C["span Цена · кэш экземпляра"]
  A --> D["strong · флаг TEXT"]
  P["price изменился"] --> D
```

## Проверка компилятора 3.5.47

```js
import { compile } from '@vue/compiler-dom'
const template = '<article class="card"><span>Цена</span><strong>{{ price }}</strong></article>'
console.log(compile(template, { hoistStatic: true }).code)
```

В результате этого запуска объект `{ class: "card" }` находится за пределами `render`. Для `span` генерируется чтение `_cache[0]` и создание узла только при незаполненном слоте с флагом `-1 /* CACHED */`. У `strong` флаг `1 /* TEXT */`. В другом режиме компиляции или для большой группы статических узлов форма вывода может отличаться.

## Схема принятия решения

В [`packages/compiler-core/src/transforms/cacheStatic.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/src/transforms/cacheStatic.ts) найдите вычисление уровня константности, `context.hoist` для подходящих выражений и `context.cache` для узлов. Название опции `hoistStatic` сохранилось. В этой версии файл трансформации называется `cacheStatic.ts`.

В [`packages/shared/src/patchFlags.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/patchFlags.ts) отрицательные значения имеют специальный смысл. `CACHED` указывает на кэшированный узел, `BAIL` требует выхода из оптимизированного режима. Эти значения нужно сравнивать отдельно от положительных битовых масок. Историческое имя `HOISTED` встречается в старых разборах.

Сопоставьте случай с изменяемым классом и случай с постоянной подписью в [`packages/compiler-core/__tests__/transforms/cacheStatic.spec.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-core/__tests__/transforms/cacheStatic.spec.ts). Если оптимизация пропала, проверьте директивы, пользовательские компоненты и выражения, которые могут зависеть от экземпляра.

[[Compiler Optimizations & Static Hoisting]] · [[block tracking logic]] · [[patch flags generation]]
