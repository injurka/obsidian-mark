---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Custom Renderers & createRenderer

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), `createRenderer` из `@vue/runtime-core` (публичный API). Vapor Mode в 3.6 RC свой рендерер не использует — это отдельный путь компиляции.

**Custom renderer** — это Vue без DOM: вы даёте рантайму набор операций над «узлами» своей платформы, а он продолжает делать всё остальное — реактивность, компоненты, `setup`, директивы, `provide/inject`, планировщик. Так появляются рендереры для Canvas, WebGL, терминала, нативных платформ и тестовых деревьев. `@vue/runtime-dom` устроен точно так же: это `createRenderer` с DOM-операциями.

## Зачем

| Платформа | Хост-узлы | Что даёт Vue |
|---|---|---|
| Canvas 2D / WebGL | объекты сцены, draw-команды | декларативное описание сцены и реактивные props |
| Терминал | строки/ячейки TUI | компонентная композиция и состояние |
| Нативные платформы | view-объекты ОС | один код на web + native (подход NativeScript) |
| Тесты | виртуальное дерево | проверка структуры без браузера |
| Генераторы (PDF, SVG-строки, email) | строки/примитивы | шаблоны и логика вместо конкатенации |

Правило: свой рендерер нужен, когда целевая платформа **не DOM**, но хочется сохранить компонентную модель Vue.

## Контракт RendererOptions

`createRenderer(options)` возвращает `{ render, createApp }`. Обязательных операций немного, но каждая обязана вести себя как DOM-аналог.

| Опция | Назначение |
|---|---|
| `createElement(type)` | создать элемент хоста |
| `createText(text)` | текстовый узел |
| `createComment(text)` | комментарий (нужен для `v-if`, фрагментов, `Teleport`) |
| `setText(node, text)` | обновить текст |
| `setElementText(el, text)` | заменить всё содержимое элемента строкой |
| `insert(el, parent, anchor)` | вставить перед `anchor` или в конец |
| `remove(el)` | удалить узел |
| `parentNode(el)` | родитель |
| `nextSibling(el)` | следующий сосед (нужен diff-алгоритму и `move`) |
| `patchProp(el, key, prev, next, ns?, parent?)` | props, `class`, `style`, `onXxx`, `value` |
| `querySelector?`, `setScopeId?`, `cloneNode?`, `insertStaticContent?` | опционально: нужны для `Teleport`, scoped CSS, статики |

`patchProp` — сердце рендерера: именно здесь решается, чем станет `class="a b"` или `onClick` на вашей платформе.

Схема: путь от шаблона до нестандартного хоста — где именно подключаются ваши `nodeOps` и `patchProp`.

```mermaid
flowchart TD
  A["Шаблон или h()"] --> B["render(): VNode-дерево"]
  B --> C["patch()"]
  C --> D["nodeOps: create, insert, remove, setText"]
  C --> E["patchProp: props, class, style, события"]
  D --> F["Ваш хост: Canvas, WebGL, терминал, тест-дерево"]
  E --> F
```

## Минимальный рендерер

Пример целиком рабочий: рендерит компонент в обычное JS-дерево, которое можно сериализовать, сравнить в тесте или отдать в другой слой отрисовки.

```ts
// src/renderer/tree.ts
import { createRenderer, type RendererOptions } from 'vue'

export interface HostNode {
  kind: 'element' | 'text' | 'comment'
  tag?: string
  text?: string
  props: Record<string, unknown>
  children: HostNode[]
  parent: HostNode | null
}

export function createHostNode(kind: HostNode['kind'], init: Partial<HostNode> = {}): HostNode {
  return { kind, props: {}, children: [], parent: null, ...init }
}

function detach(node: HostNode) {
  const parent = node.parent
  if (!parent) return
  const index = parent.children.indexOf(node)
  if (index > -1) parent.children.splice(index, 1)
  node.parent = null
}

const options: RendererOptions<HostNode, HostNode> = {
  createElement: (tag) => createHostNode('element', { tag }),
  createText: (text) => createHostNode('text', { text }),
  createComment: (text) => createHostNode('comment', { text }),

  setText: (node, text) => {
    node.text = text
  },

  setElementText: (el, text) => {
    el.children.forEach((child) => { child.parent = null })
    el.children = text ? [createHostNode('text', { text, parent: el })] : []
  },

  insert: (node, parent, anchor = null) => {
    detach(node) // узел мог быть в другом месте — сначала вынимаем
    const index = anchor ? parent.children.indexOf(anchor) : -1
    if (index > -1) parent.children.splice(index, 0, node)
    else parent.children.push(node)
    node.parent = parent
  },

  remove: (node) => detach(node),

  parentNode: (node) => node.parent,

  nextSibling: (node) => {
    const siblings = node.parent?.children
    if (!siblings) return null
    const index = siblings.indexOf(node)
    return siblings[index + 1] ?? null
  },

  patchProp: (el, key, _prev, next) => {
    if (next == null || next === false) delete el.props[key]
    else el.props[key] = next
  },
}

export const { createApp, render } = createRenderer<HostNode, HostNode>(options)
```

## Использование

```ts
// src/renderer/demo.ts
import { h } from 'vue'
import { createApp, createHostNode, type HostNode } from './tree'

const App = {
  render: () => h('page', { lang: 'ru' }, [h('title', 'Заметки'), h('text', 'Привет')]),
}

const root: HostNode = createHostNode('element', { tag: 'root' })
createApp(App).mount(root)

console.log(JSON.stringify(root.children, null, 2))
// [ { "kind": "element", "tag": "page", "props": { "lang": "ru" }, "children": [...] } ]
```

Что при этом работает «бесплатно», потому что это уровень ядра, а не DOM:

- `ref`, `computed`, `watch`, `onMounted`/`onUnmounted`;
- компоненты, `props`, `emits`, `slots`, `provide/inject`;
- `v-if`, `v-for`, `v-show` (в `v-show` используется `patchProp` с `style.display`);
- `KeepAlive`, `Teleport` (нужен `querySelector` в опциях), `Transition` — с оговорками;
- а вот `defineCustomElement` не заработает: он прибит к DOM.

Для Canvas типичный `nodeOps` создаёт объекты сцены, а `patchProp` записывает `x`, `y`, `fill`, после чего отдельный `requestAnimationFrame`-цикл рисует сцену. Не рисуйте из `patchProp`: патчей за кадр может быть сотня.

## @vue/runtime-test

Внутренний пакет монорепозитория Vue (`packages/runtime-test`) — собственный рендерер на том же `createRenderer`. На нём написаны тесты ядра: он даёт `nodeOps` и `patchProp` для виртуального дерева и помощник `serialize()` для снимка результата — компонент монтируется в виртуальный контейнер, а проверяется структура, без браузера.

Пакет **не публичный API**: в приложении его не используй. Для своих компонентных тестов бери [[Vue Test Utils (VTU)]] и jsdom/happy-dom.

## Производительность

- Рендерер не ускоряет реактивность: стоимость = ваши `nodeOps` × число патчей. Медленный `patchProp` (например, `setAttribute` на каждый чих) замедлит всё.
- Крупные данные сцены держи в `shallowRef`, иначе первый же `reactive` обойдёт тысячи фигур и создаст прокси на каждую.
- Батчинг: накапливай «грязные» узлы в `patchProp` и рисуй один раз в `requestAnimationFrame`, а не на каждый патч.
- `insertStaticContent` позволяет вставить большой статический кусок одним вызовом вместо серии `createElement`/`insert`.
- Не создавай объекты в горячем пути (`insert`, `nextSibling`): GC-паузы на 10k узлах заметны.

## Когда не надо

- Нужны DOM-возможности: `Transition` (CSS-классы), `Teleport` по селектору, `v-model` на `<input>`, `v-html`, `defineCustomElement`.
- Нужны доступность и SEO — DOM-рендерер уже даёт семантику из коробки.
- Уже есть движок (PixiJS, Three.js): держи Vue для панелей и состояния, а сцену отдай движку — свой рендерер станет лишним слоем.
- Задача — «ускорить» обычное приложение: сначала измерь, потом смотри в сторону [[Vapor Mode (No Virtual DOM)]], а не своего рендерера.

> [!warning] Свой рендерер — это API-контракт на годы. Ошибка в `nextSibling` или `insert` ломает diff и даёт неуловимые баги вида «элемент не на месте после `v-if`». Покрывай `nodeOps` тестами на порядок вставки и удаления.

## Связанное

- [[Rendering Mechanism]] — как VNode превращается в узлы у стандартного DOM-рендерера.
- [[Virtual DOM, Compiler & Scheduler]] — что именно вызывает `patch()` и когда.
- [[Render Function]] — `h()` как единственный источник VNode для своего рендерера.
- [[Vapor Mode (No Virtual DOM)]] — альтернатива VDOM без кастомного хоста (3.6 RC).
- [[Web Components & defineCustomElement]] — обратный путь: Vue-компонент внутри чужого DOM.
