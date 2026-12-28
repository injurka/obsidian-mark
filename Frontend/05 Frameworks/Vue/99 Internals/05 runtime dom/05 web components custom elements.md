---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime-dom
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# 05. Web Components и Кастомные Элементы (Custom Elements API)

> Версия исходников · [Vue 3.5.47 · apiCustomElement.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/apiCustomElement.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Здесь — устройство `runtime-dom` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Два направления:** распознавание нативных тегов при рендере (`isCustomElement` отключает резолв компонента) и `defineCustomElement`, возвращающий класс-наследник `HTMLElement`.
- **Класс-обёртка:** `VueElement` в конструкторе вызывает `attachShadow({ mode: 'open' })`; `connectedCallback` лениво создаёт приложение, инжектит `styles` в ShadowRoot и монтирует туда.
- **`disconnectedCallback` отложен на `nextTick`:** перемещение узла в DOM даёт пару disconnect→connect, немедленный `unmount` разрушил бы инстанс.
- **`attributeChangedCallback`** синхронизирует HTML-атрибут с реактивными пропсами (`_resolveProps`), а `observedAttributes` строится из объявленных пропсов.

## Визуализация (Mermaid)

Архитектура `defineCustomElement` Wrapper'а:
```mermaid
classDiagram
    class HTMLElement {
        <<native>>
        +connectedCallback()
        +disconnectedCallback()
        +attributeChangedCallback()
    }
    class VueElement {
        -_instance: ComponentInternalInstance
        -_app: App
        -_renderRoot: ShadowRoot
        +connectedCallback() : Mount Vue App
        +disconnectedCallback() : Unmount Vue App
        +attributeChangedCallback() : Update Props
    }
    class VueComponent {
        <<vdom>>
        +setup()
        +render()
    }

    HTMLElement <|-- VueElement : Наследует (extends)
    VueElement *-- VueComponent : Содержит внутри (Mounts)
```

## Ссылки на исходный код
- Точка входа API: [`packages/runtime-dom/src/apiCustomElement.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/apiCustomElement.ts)
- Поддержка чужих компонентов (Compiler options): [`packages/compiler-dom/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-dom/src/index.ts) (`isCustomElement`)

## Разбор реализации (Code Deep Dive)

Рассмотрим, как работает `defineCustomElement`. Это функция, которая принимает опции компонента Vue и возвращает класс (constructor), наследующий нативный `HTMLElement`.

```typescript
// packages/runtime-dom/src/apiCustomElement.ts

export const defineCustomElement = (
  options: any,
  hydratable?: boolean,
  plugins?: any[]
) => {
  const Comp = defineComponent(options)

  // Возвращаем класс, который браузер будет использовать для создания ноды
  class VueCustomElement extends VueElement {
    static def = Comp
    constructor(initialProps?: Record<string, any>) {
      super(Comp, initialProps, hydratable, plugins)
    }
  }

  return VueCustomElement
}

// Базовый класс-обертка
export class VueElement extends HTMLElement {
  public _instance: ComponentInternalInstance | null = null
  private _renderRoot!: ShadowRoot

  constructor(
    private _def: ComponentOptions,
    // ...
  ) {
    super()
    // 1. Создаем Shadow DOM. Инкапсуляция стилей!
    this._renderRoot = this.attachShadow({ mode: 'open' })
  }

  // Хук нативного Web Component API: элемент вставлен в DOM
  connectedCallback() {
    if (!this._instance) {
      // Лениво создаем приложение Vue внутри Custom Element'а
      const app = createApp(this._def)

      // Связываем стили (вставляем внутрь ShadowRoot)
      this._injectStyles(app, this._def.styles)

      // Монтируем Vue приложение прямо в свой ShadowRoot
      this._instance = app.mount(this._renderRoot).$
    }
  }

  // Хук нативного Web Component API: элемент удален из DOM
  disconnectedCallback() {
    // Оптимизация: мы не уничтожаем инстанс сразу.
    // Элемент могут перенести в другое место DOM дерева (сработает connected -> disconnected -> connected).
    // Поэтому используем микротаск.
    nextTick(() => {
      if (!this.isConnected && this._instance) {
        this._app!.unmount()
        this._instance = null
      }
    })
  }

  // Хук нативного Web Component API: изменился атрибут
  attributeChangedCallback(name: string, oldValue: string, newValue: string | null) {
    if (this._instance) {
      // Синхронизируем HTML-атрибут с реактивными props Vue-компонента
      this._resolveProps(name, newValue)
    }
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Shadow DOM и инкапсуляция СТИЛЕЙ**:
   Компоненты, собранные через `defineCustomElement`, всегда используют `ShadowRoot`. Это означает, что глобальные стили страницы (даже Tailwind или Bootstrap) **не проникают** внутрь компонента. Чтобы стили работа SFC (`<style>`) работали, vue-loader/vite-plugin-vue трансформируют CSS в строки и передают их в свойство `options.styles` компонента. `VueElement` вставляет эти строки через `<style>` теги прямо внутрь ShadowRoot при `connectedCallback`.

2. **Отложенный Unmount (The Disconnected Flashing Issue)**:
   В DOM часто случаются операции перемещения узлов (например, сортировка списков через Drag & Drop). При перемещении узла браузер синхронно вызывает `disconnectedCallback`, а затем `connectedCallback`. Если бы Vue уничтожал приложение (`app.unmount()`) сразу при `disconnected`, то при простом перемещении ноды всё состояние компонента бы терялось, и он бы перерисовывался с нуля. Поэтому Vue ждет следующего тика (`nextTick`) и проверяет `this.isConnected`. Если элемент уже вставлен обратно, размонтирование отменяется.

3. **Проброс Слотов (Slot Bridging)**:
   Нативные слоты Web Components (`<slot>`) и слоты Vue (`<slot>`) — это разные вещи. `VueElement` содержит сложную логику, которая перехватывает нативные дочерние узлы `HTMLElement` (light DOM) и "оборачивает" их в рендер-функции, чтобы передать внутрь Vue-приложения как обычные VNode слоты, сохраняя семантику Vue.

## Связанное

- [[Rendering Mechanism]] — канон темы
