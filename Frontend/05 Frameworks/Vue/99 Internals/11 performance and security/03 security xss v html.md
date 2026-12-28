---
type: internal
tags:
  - vue/internals
  - vue/internals/performance
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Performance Optimization]]"
---

# Безопасность: XSS и `v-html`

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Performance Optimization]].
> Версия исходников · [Vue 3.5.47 · props.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/props.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)

- **Интерполяция и `v-bind` идут через `textContent`/`setAttribute`**, поэтому HTML из данных не исполняется — это дефолт, а не опция.
- **`v-html` компилируется в прямое `el.innerHTML = value`**; санитайзера в ядре нет — сознательный trade-off между размером бандла и безопасностью из коробки.
- **На сервере `textContent` не существует:** `ssrInterpolate`/`ssrRenderAttrs` экранируют вручную (`&`, `<`, `>`, `"`), и пропуск здесь даёт XSS прямо в SSR-HTML.
- **URL-атрибуты (`href`, `src`) ядро не валидирует:** `javascript:` остаётся ответственностью приложения.

## 2. Визуализация (Mermaid)

```mermaid
flowchart TD
    Data[Пользовательские данные] --> Condition{Тип биндинга?}
    Condition -- "{{ text }}" --> Text[DOM node.textContent]
    Condition -- "v-bind:id" --> Attr[DOM node.setAttribute]
    Condition -- "v-html" --> Html[DOM node.innerHTML]

    Text --> Safe["Безопасно (Escaped by Browser)"]
    Attr --> Safe
    Html --> Danger[Внимание: Прямая инъекция DOM!]

    Danger --> UserSanitize[Требуется DOMPurify от разработчика]
```

## 3. Ссылки на исходный код
- [`packages/runtime-dom/src/modules/props.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/props.ts) (patchDOMProp)
- [`packages/shared/src/escapeHtml.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/escapeHtml.ts) (SSR escaping)

## 4. Разбор реализации (Code Deep Dive)

В рантайме браузера Vue использует нативные безопасные API:

```typescript
// packages/runtime-dom/src/nodeOps.ts
export const nodeOps = {
  // Установка текста всегда безопасна
  setElementText: (el, text) => {
    el.textContent = text
  },
  // ...
}
```

Директива `v-html` компилируется в прямое назначение свойства `innerHTML`:

```typescript
// packages/runtime-dom/src/modules/props.ts (patchDOMProp - обработка v-html)
if (key === 'innerHTML' || key === 'textContent') {
  if (value != null) {
    // ВНИМАНИЕ: Здесь нет встроенной валидации.
    // Фреймворк полностью доверяет переданному value.
    el[key] = value
  }
  return
}
```

В контексте **SSR (Server-Side Rendering)** Vue должен вручную экранировать все атрибуты и текст, так как браузерного `textContent` на сервере не существует:

```typescript
// packages/shared/src/escapeHtml.ts
const escapeRE = /["'&<>]/
export function escapeHtml(string: unknown): string {
  const str = '' + string
  const match = escapeRE.exec(str)
  // ... быстрая замена спецсимволов на HTML-сущности (&lt;, &gt;, &amp;)
  // Этот алгоритм сильно оптимизирован на посимвольный обход для скорости SSR.
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)

- **Почему нет встроенного санитайзера?** Включение мощного санитайзера вроде `DOMPurify` добавило бы 10-20kb к размеру ядра Vue. Большинству приложений `v-html` не нужен. Встраивание легкого/наивного санитайзера — еще хуже, так как это создает ложное чувство безопасности и легко обходится хакерами.
- **Атрибуты:** `v-bind:href` не проверяется на протоколы `javascript:`. Vue считает это ответственностью разработчика. Если вы биндите пользовательский URL к `href`, злоумышленник может внедрить `javascript:alert(1)`.
- **Опасные контексты:** Нельзя позволять пользователям контролировать шаблоны компонента (передавать строку в `compile()` на клиенте). Компилятор Vue допускает выполнение произвольного JS в AST выражениях.

## Связанное

- [[Performance Optimization]]
