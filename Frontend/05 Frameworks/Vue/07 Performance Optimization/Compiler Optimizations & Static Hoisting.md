---
type: note
tags:
  - vue/performance
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Compiler Optimizations & Static Hoisting

> [!info] Актуально на декабрь 2026: Vue 3.5.47. Описанные оптимизации работают в stable; в Vue 3.6 RC компилятор для Vapor-компонентов генерирует другой код (см. [[Vapor Mode (No Virtual DOM)]]).

Vue-компилятор — это AOT-оптимизатор: он анализирует шаблон до запуска и вкладывает в сгенерированный код подсказки, которые рантайм использует, чтобы не обходить всё дерево. Шаблон в Vue не «медленнее render-функции» — наоборот, он даёт компилятору информацию, которой у ручного `h()` нет.

## Что компилятор делает сам

| Оптимизация | Суть | Что экономит |
|---|---|---|
| Static hoisting | Статические VNode создаются один раз и переиспользуются | Аллокации и diff на каждом обновлении |
| Static vnode | Несколько статических элементов подряд склеиваются в HTML-строку | Создание десятков VNode, монтирование через `innerHTML` |
| Patch flags | Битовая маска того, что может измениться в узле | Полный обход props и children |
| Block tree | Плоский список только динамических потомков блока | Обход статических ветвей при патче |
| Cache handlers | Инлайн-обработчики кэшируются в `_cache` | Пересоздание функций на каждом рендере |
| `v-once` / `v-memo` | Ручное кэширование поддерева | Рендер и diff заведомо неизменяемой части |
| SSR-трансформации | Шаблон компилируется в конкатенацию строк | Создание VNode на сервере |

Схема: путь шаблона через компилятор — где включается hoisting, откуда берутся patch flags и как block tree сокращает работу патчера.

```mermaid
flowchart TD
    A["Шаблон SFC"] --> B["compileTemplate"]
    B --> C{"Узел статичен?"}
    C -- "да" --> D["Static hoisting: VNode в _cache"]
    C -- "нет" --> E["Динамический узел"]
    D --> F{"Пять и больше подряд?"}
    F -- "да" --> G["_createStaticVNode: одна HTML-строка"]
    F -- "нет" --> H["VNode с флагом -1 CACHED"]
    E --> I["Patch flag: TEXT, CLASS, STYLE, PROPS"]
    I --> J["Block tree: dynamicChildren"]
    J --> K["patch обходит только флаги"]
    H --> L["Патч поддерева пропущен"]
    G --> L
    K --> M["Точечное обновление DOM"]
```

## Static hoisting

Возьмём шаблон, где шапка полностью статична, а ниже есть динамический `input` и список:

```vue
<template>
  <header class="app-header">
    <img class="logo" src="/logo.svg" alt="Vue">
    <h1>Каталог</h1>
  </header>
  <input :value="query" @input="onInput">
  <ul>
    <li v-for="item in filtered" :key="item.id" :class="{ active: item.id === activeId }">
      {{ item.title }}
    </li>
  </ul>
</template>
```

Упрощённый реальный вывод `@vue/compiler-sfc` (Vue 3.5.47):

```js
const _hoisted_1 = ["value"]

export function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock(_Fragment, null, [
    // шапка создаётся один раз и переиспользуется
    _cache[1] || (_cache[1] = _createElementVNode("header", { class: "app-header" }, [
      _createElementVNode("img", { class: "logo", src: "/logo.svg", alt: "Vue" }),
      _createElementVNode("h1", null, "Каталог")
    ], -1 /* CACHED */)),

    _createElementVNode("input", {
      value: _ctx.query,
      // обработчик тоже закэширован
      onInput: _cache[0] || (_cache[0] = (...args) => (_ctx.onInput && _ctx.onInput(...args)))
    }, null, 40 /* PROPS, NEED_HYDRATION */, _hoisted_1),

    _createElementVNode("ul", null, [
      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.filtered, (item) => {
        return (_openBlock(), _createElementBlock("li", {
          key: item.id,
          class: _normalizeClass({ active: item.id === _ctx.activeId })
        }, _toDisplayString(item.title), 3 /* TEXT, CLASS */))
      }), 128 /* KEYED_FRAGMENT */))
    ])
  ], 64 /* STABLE_FRAGMENT */))
}
```

Что здесь важно:

- `_hoisted_1` — статический массив имён props для `input`; создаётся на уровне модуля.
- `_cache[1]` — VNode шапки. При следующем рендере вернётся тот же объект, и патчер пропустит его целиком.
- `-1 /* CACHED */` — служебный patch flag для закэшированного VNode.
- `40 = 8 (PROPS) + 32 (NEED_HYDRATION)`, `3 = 1 (TEXT) + 2 (CLASS)` — маски, по которым рантайм понимает, что именно обновлять.

Если подряд идёт пять и больше статических элементов, компилятор склеивает их в одну HTML-строку:

```js
_cache[0] || (_cache[0] = _createStaticVNode(
  '<div class="foo">foo</div><div class="foo">foo</div><div class="foo">foo</div>' +
  '<div class="foo">foo</div><div class="foo">foo</div>',
  5
))
```

Такой узел монтируется установкой `innerHTML`, а не созданием каждого VNode по отдельности.

## Patch flags

| Флаг | Значение | Когда ставится |
|---|---|---|
| `TEXT` | 1 | Текстовое содержимое может измениться |
| `CLASS` | 2 | Динамический `class` |
| `STYLE` | 4 | Динамический `style` |
| `PROPS` | 8 | Динамические атрибуты/props, кроме class/style |
| `FULL_PROPS` | 16 | Набор props может меняться (спред, `v-bind="obj"`) |
| `NEED_HYDRATION` | 32 | Узлу нужна проверка/навешивание обработчиков при гидрации |
| `STABLE_FRAGMENT` | 64 | Порядок детей фрагмента не меняется |
| `KEYED_FRAGMENT` | 128 | `v-for` с `key` |
| `UNKEYED_FRAGMENT` | 256 | `v-for` без `key` |
| `NEED_PATCH` | 512 | Нужен вызов директивы/hook без изменения props |
| `DYNAMIC_SLOTS` | 1024 | Динамический набор слотов компонента |
| `DEV_ROOT_FRAGMENT` | 2048 | Dev-маркер корневого фрагмента |
| `CACHED` | −1 | VNode закэширован (`v-once`, hoisting) |

Флаги комбинируются побитово: `TEXT | CLASS = 3`. Рантайм проверяет `vnode.patchFlag & PatchFlags.CLASS` — это дешевле, чем сравнивать весь объект props.

> [!tip] Если пишешь render-функцию вручную, patch flags можно расставлять самому, но обычно это не нужно: шаблон делает это точнее и безопаснее.

## Block tree

Блок — часть шаблона со стабильной внутренней структурой. Корень шаблона и каждый `v-if`/`v-for` создают новый блок. Внутри блока компилятор собирает плоский массив только динамических потомков:

```vue
<div>                     <!-- корневой block -->
  <div>...</div>          <!-- не отслеживается -->
  <div :id="id"></div>    <!-- отслеживается -->
  <div>
    <div>{{ bar }}</div>  <!-- отслеживается -->
  </div>
</div>
```

Рантайм обходит не всё дерево, а `dynamicChildren` блока. Поэтому обновление компонента с большой статической разметкой стоит примерно столько же, сколько обновление нескольких динамических узлов. `v-if`/`v-for` создают вложенные блоки, чтобы структура родителя оставалась стабильной.

Блоки и patch flags ускоряют и гидрацию: одному элементу можно пройти быстрый путь по флагу, а обходить нужно только блоки и их динамических потомков — это частичная гидрация на уровне шаблона.

## Cache handlers

В SFC-компиляторе (`@vue/compiler-sfc`, `@vitejs/plugin-vue`) `cacheHandlers` включён по умолчанию; в `@vue/compiler-dom` его нужно включить явно. Инлайн-обработчик компилируется в функцию, которая создаётся один раз и кладётся в `_cache`:

```vue
<button @click="count++">{{ count }}</button>
```

```js
_createElementBlock("button", {
  onClick: _cache[0] || (_cache[0] = $event => (_ctx.count++))
}, _toDisplayString(_ctx.count), 1 /* TEXT */)
```

Для ссылки на метод компилятор тоже делает стабильную обёртку:

```js
onClick: _cache[0] || (_cache[0] = (...args) => (_ctx.onClick && _ctx.onClick(...args)))
```

Это важно, когда обработчик передаётся дальше как prop: функция не меняет ссылку на каждом рендере. Но если обработчик зависит от локальной переменной `v-for` или динамического аргумента, кэш не применяется — иначе вызов был бы с устаревшим замыканием.

## Что компилятор не может

| Ситуация | Почему оптимизация ломается |
|---|---|
| Ручная render-функция или JSX | Компилятор не видит шаблон; JSX-плагин расставляет флаги лишь частично |
| `v-html` | Внутренняя разметка вставляется как строка, VNode внутри неё нет |
| Полностью динамический набор props (`v-bind="obj"`) | Компилятор не знает, какие props изменятся → `FULL_PROPS` |
| Динамическое имя компонента/слота | Требует рантайм-разрешения |
| `v-if` + `v-for` на одном элементе | Приоритет директив делает структуру менее предсказуемой; вынеси в `<template>` |

## Когда компилятору не мешать

- Не оборачивай статичную разметку в `computed` или `v-memo` «на всякий случай»: компилятор уже её вынес.
- Не дроби шаблон на мелкие компоненты ради «переиспользования»: инстанс компонента дороже статического DOM-узла, а в списке на 100 строк это сотни лишних инстансов.
- Не заменяй шаблон на render-функцию без причины: теряешь patch flags и block tree.
- Не добавляй `:key` на статичные элементы внутри стабильного блока — это заставляет патчер работать с ключами.
- Не пытайся вручную кэшировать VNode: `v-once`/`v-memo` делают это корректнее и с учётом гидрации.

## Как посмотреть вывод

1. **Vue SFC Playground** — `https://play.vuejs.org`: вкладка `JS` справа показывает результат `compileTemplate` для текущего SFC.
2. **Vue Template Explorer** — `https://template-explorer.vuejs.org`: только шаблон, удобно экспериментировать с `v-memo`, `v-once`, `v-if`.
3. **Локально через `@vue/compiler-sfc`**:

```ts
// scripts/compile-probe.mts
import { readFileSync } from 'node:fs'
import { parse, compileTemplate } from '@vue/compiler-sfc'

const source = readFileSync('src/App.vue', 'utf-8')
const { descriptor, errors } = parse(source)

if (errors.length) throw new Error(errors.map(String).join('\n'))

const result = compileTemplate({
  source: descriptor.template!.content,
  filename: 'App.vue',
  id: 'app',
  compilerOptions: { hoistStatic: true, cacheHandlers: true },
})

console.log(result.code)
```

Запуск: `npx tsx scripts/compile-probe.mts`. Для чистого шаблона без SFC достаточно `compile` из `@vue/compiler-dom`.

## Пример «до/после»

❌ Наивная render-функция пересоздаёт всё дерево и все функции на каждом обновлении:

```ts
function render() {
  return h('div', [
    h('header', { class: 'app-header' }, [h('h1', 'Каталог')]),
    h('input', { value: query.value, onInput: (e) => onInput(e) }),
    h('span', `Найдено: ${filtered.value.length}`)
  ])
}
```

✅ Шаблон после компилятора: шапка закэширована, обработчик стабилен, у динамического текста стоит `TEXT`, у списка — `KEYED_FRAGMENT`:

```js
_cache[0] || (_cache[0] = _createElementVNode("header", { class: "app-header" }, [
  _createElementVNode("h1", null, "Каталог")
], -1))

_createElementVNode("span", null, "Найдено: " + _toDisplayString(_ctx.filtered.length), 1 /* TEXT */)
```

Разница не в «скорости языка», а в объёме работы: во втором случае на обновление создаётся один текстовый VNode вместо целого поддерева и новой функции-обработчика.

## Практика

**Упражнение.** Разбери скомпилированный вывод шаблона каталога и докажи, какие оптимизации сработали. — 30 минут.

**Шаги:**
1. Открой шаблон со статической шапкой, динамическим `input`, списком `v-for` и текстом-счётчиком в Vue SFC Playground (вкладка JS).
2. Найди `_cache` для шапки, `_hoisted_*`, patch flags `1`, `2`, `8`, `128` и объясни, что каждый экономит.
3. Замени `v-for` без `key` на `:key="item.id"` и сравни флаг фрагмента: `UNKEYED_FRAGMENT` должен смениться на `KEYED_FRAGMENT`.
4. Добавь `v-memo="[item.id, item.title, item.active]"` к строке списка, проверь полноту зависимостей и убери `v-memo`, если строка меняется часто.
5. Собери тот же шаблон локально через `@vue/compiler-sfc` с `cacheHandlers: true` и сравни вывод с playground.

**Критерий готовности:**
- Для каждого найденного флага назван тип обновления, который он разрешает.
- Инлайн-обработчик закэширован в `_cache`, а не создаётся на каждом рендере.
- У `v-memo` перечислены все зависимости, влияющие на строку.

**Вопросы для самопроверки.**
1. **Базовый.** Что такое static hoisting?
   <details><summary>Ответ</summary>Статические VNode создаются один раз — на уровне модуля или в `_cache` — и переиспользуются при следующих рендерах. Компилятор помечает их флагом `CACHED`, и патчер пропускает их целиком.</details>
2. **Средний.** Что означают флаги `1`, `2`, `8`, `128` и комбинация `3`?
   <details><summary>Ответ</summary>`1` — TEXT, `2` — CLASS, `8` — PROPS, `128` — KEYED_FRAGMENT. Комбинация `3` — это `TEXT | CLASS`: у узла могут измениться и текст, и класс.</details>
3. **Продвинутый.** Когда `v-memo` навредит и почему компилятор не расставляет его сам?
   <details><summary>Ответ</summary>При частых изменениях сравнение зависимостей и память на кэш не окупаются. Компилятор не знает рантайм-частоту изменений и семантику данных, поэтому решение и список зависимостей остаются ручными.</details>

## Связанное

- [[v-once & v-memo]]
- [[Vapor Mode (No Virtual DOM)]]
- [[Virtual DOM, Compiler & Scheduler]]
- [[Rendering Mechanism]]
- [[Performance Optimization]]
