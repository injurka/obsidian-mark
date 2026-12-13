---
type: note
tags:
  - vue/core
  - vue/core/render
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# VNodes & Template Compilation

VNode — это обычный JS-объект, описывающий узел интерфейса; шаблон Vue компилируется в функцию, которая эти объекты создаёт. Рантайм сравнивает два дерева vnode и применяет к DOM только реальные различия. Понимание этой пары «шаблон → vnode → patch» объясняет все оптимизации компилятора и большинство странных ошибок рендера.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode — в Vapor-компонентах vnode не создаются вовсе).

Схема: конвейер от шаблона до DOM — три фазы компилятора, затем рендер, block tree и патч только динамических узлов.

```mermaid
flowchart TD
    T["Шаблон: div с интерполяцией msg"] --> P["parse: HTML в AST шаблона"]
    P --> TR["transform: v-if и v-for в блоки, статика hoisted"]
    TR --> CG["codegen: JS-функция render"]
    CG --> R["render при монтировании"]
    R --> V["VNode: type, props, children, key"]
    V --> BT["block tree: dynamicChildren и patchFlag"]
    BT --> PT["patch обходит только динамических потомков"]
    PT --> D["DOM обновлён минимально"]
```

## Что такое VNode

```ts
const vnode = h('div', { id: 'foo', onClick: handler }, 'привет')
```

| Поле | Тип | Смысл |
|---|---|---|
| `type` | `string \| Component \| symbol` | тег, объект компонента или встроенный тип (Text/Fragment) |
| `props` | `object \| null` | атрибуты, DOM-props, `onXxx`-слушатели |
| `children` | `string \| VNode[] \| Slots \| null` | потомки в нормализованном виде |
| `key` | `string \| number \| null` | идентичность узла для diff |
| `shapeFlag` | `number` | битовая маска: элемент/компонент + тип детей |
| `patchFlag` | `number` | подсказка рантайму, что именно может меняться |
| `dynamicChildren` | `VNode[] \| null` | плоский список динамических потомков блока |
| `el` | `Node \| null` | ссылка на реальный DOM-узел |
| `component` | `ComponentInternalInstance \| null` | инстанс для компонентных vnode |
| `ref`, `appContext`, `scopeId` | — | шаблонные рефы, контекст приложения, scoped-стили |

Публично документированы только `type`, `props`, `children` и `key` — на остальные опираться не стоит, они внутренние.

## Встроенные типы узлов

```ts
import { h, Fragment, Text, Comment, Static } from 'vue'

h(Fragment, null, [h('div'), h('div')]) // несколько корней
h(Text, null, 'просто текст')
h(Comment, null, 'служебный комментарий')
h(Static, null, '<div>готовая HTML-строка</div>')
```

`Fragment` появляется у любого много-корневого шаблона, `Text` — у текстовых узлов между элементами, `Static` — у «схлопнутых» статических блоков, которые монтируются через `innerHTML`.

## shapeFlag: одна маска вместо проверок

`shapeFlag` — битовая маска, где младшие биты отвечают за вид узла, а старшие — за формат детей.

| Флаг | Значение | Что означает |
|---|---|---|
| `ELEMENT` | 1 | DOM-элемент |
| `FUNCTIONAL_COMPONENT` | 2 | функциональный компонент |
| `STATEFUL_COMPONENT` | 4 | компонент с состоянием |
| `TEXT_CHILDREN` | 8 | `children` — строка |
| `ARRAY_CHILDREN` | 16 | `children` — массив vnode |
| `SLOTS_CHILDREN` | 32 | `children` — объект слотов |
| `TELEPORT` | 64 | `<Teleport>` |
| `SUSPENSE` | 128 | `<Suspense>` |
| `COMPONENT` | 6 | `2 \| 4`, любой компонент |

Проверка — одно побитовое `&` вместо трёх `instanceof`: `vnode.shapeFlag & ShapeFlags.ELEMENT`. Дети-строка и дети-массив mutually exclusive: `8 | 16` одновременно не бывает, поэтому достаточно одного сравнения.

## Как шаблон компилируется в render

```vue-html
<div>{{ msg }}</div>
```

```js
import {
  createElementBlock as _createElementBlock,
  toDisplayString as _toDisplayString,
  openBlock as _openBlock,
} from 'vue'

export function render(_ctx, _cache) {
  return (
    _openBlock(),
    _createElementBlock('div', null, _toDisplayString(_ctx.msg), 1 /* TEXT */)
  )
}
```

Три фазы компилятора:

1. **parse** — HTML-строка превращается в AST шаблона (сохраняются позиции для source map).
2. **transform** — AST обходится трансформерами: `v-if`/`v-for` превращаются в структуру блоков, `:class` — в `normalizeClass`, статика помечается как hoisted.
3. **codegen** — AST печатается как JS-функция с вызовами `createElementVNode` / `createElementBlock` и числовыми флагами.

Компиляция выполняется на этапе сборки (`@vitejs/plugin-vue`), поэтому в проде шаблонов в бандле нет. Runtime-компилятор нужен только при `template:` в рантайме или при CDN-подключении.

## Block tree и patch flags

Обычный virtual DOM обходит всё дерево при каждом обновлении. Vue добавляет к нему статический анализ: элементы с динамикой помечаются `patchFlag`, а блоки собирают **плоский список** только динамических потомков.

```js
// <div :class="{ active }"> после компиляции:
_createElementVNode('div', { class: _normalizeClass({ active: _ctx.active }) }, null, 2 /* CLASS */)
```

| Patch flag | Значение | Что разрешает рантайму |
|---|---|---|
| `TEXT` | 1 | обновить только текст |
| `CLASS` | 2 | обновить только `class` |
| `STYLE` | 4 | обновить только `style` |
| `PROPS` | 8 | обновить перечисленные props |
| `FULL_PROPS` | 16 | сравнить набор ключей (есть `v-bind="obj"`) |
| `NEED_HYDRATION` | 32 | нужна проверка при гидрации |
| `STABLE_FRAGMENT` | 64 | фрагмент с неизменным порядком детей |
| `KEYED_FRAGMENT` | 128 | `v-for` с ключами |
| `UNKEYED_FRAGMENT` | 256 | `v-for` без ключей |
| `NEED_PATCH` | 512 | кастомная директива или ref трогают узел |
| `DYNAMIC_SLOTS` | 1024 | динамический набор слотов |
| `HOISTED` | −1 | статический узел, не патчится вовсе |
| `BAIL` | −2 | компилятор сдался — полный diff узла |

`v-if` и `v-for` создают собственные блоки, которые вкладываются в `dynamicChildren` родителя. Поэтому при обновлении Vue идёт не по всему дереву, а по одному списку динамических узлов — это и называется tree flattening. Тот же механизм ускоряет SSR-гидрацию: проверять нужно только блоки и их динамических потомков.

## `h()` — ручное создание vnode

```ts
import { h, ref } from 'vue'

const count = ref(0)

const Counter = () =>
  h('button', { class: 'btn', onClick: () => count.value++ }, `Нажали ${count.value} раз`)
```

Правила `h()`:

- обязателен только `type`; `props` можно опустить (`h('div', 'текст')`);
- события — `onXxx`, модификаторы — префиксы `.prop`/`^attr`;
- `class`/`style` принимают строку, массив, объект;
- `children` — строка, массив, функция (слот) или объект слотов.

Для компонентов слоты передаются функцией, а `null` на месте props обязателен, иначе объект слотов примут за props:

```ts
h(MyCard, null, {
  default: () => 'контент',
  footer: ({ total }: { total: number }) => h('b', total),
})
```

## Нормализация children

Что бы ты ни передал, до рендера `children` приводится к предсказуемому виду:

| Вход | Результат |
|---|---|
| `'текст'`, число | один Text-vnode |
| массив vnode | массив с поднятыми текстовыми узлами |
| `null` / `undefined` / `false` | пусто (узел без детей) |
| функция | default-слот (`{ default: fn }`) |
| объект с функциями | объект слотов |

Отсюда практическое правило: `v-if` внутри `h()` не нужен — просто верни `null`, и узел не появится.

## Ключи

`key` — идентичность узла: при diff Vue сопоставляет старые и новые vnode по паре `type` + `key`, а не по индексу в массиве.

```vue-html
<!-- ❌ без ключа: при вставке в начало состояние «переезжает» на соседа -->
<li v-for="item in items">{{ item.name }} <input /></li>

<!-- ✅ с ключом: инстансы и DOM переиспользуются корректно -->
<li v-for="item in items" :key="item.id">{{ item.name }} <input /></li>
```

Один и тот же vnode нельзя использовать дважды в дереве — Vue выдаст ошибку о дублирующихся vnode. Нужно много одинаковых узлов — создавай их фабрикой в цикле.

## Почему не хранить vnode в `ref`

```ts
// ❌ vnode — снимок одного рендера, а не живой узел
const cached = ref(h('div', 'привет'))
```

Причины:

1. **VNode — снимок.** Он связан с конкретным рендером и после патча устаревает: `el` может указывать на удалённый узел.
2. **Реактивная обёртка.** `ref` завернёт vnode в прокси: лишние затраты и сломанные сравнения по идентичности.
3. **Повторное использование запрещено.** Один и тот же vnode в двух местах — ошибка «duplicate vnode»; Vue ожидает новый объект на каждый рендер.
4. **Проще хранить состояние.** Храни данные или компонент (`shallowRef(Comp)`), а vnode создавай в `render`/шаблоне каждый раз.

Если очень нужно отложить отрисовку, кэшируй **результат функции** (`shallowRef(() => h(...))`) или используй `v-memo`/`<KeepAlive>`, а не сам vnode.

## Связанное

- [[h() function]]
- [[Vue JSX (Babel)]]
- [[Rendering Mechanism]]
- [[Virtual DOM, Compiler & Scheduler]]
- [[Compiler Optimizations & Static Hoisting]]
