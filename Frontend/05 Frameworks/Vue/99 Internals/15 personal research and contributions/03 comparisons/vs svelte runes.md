---
type: internal
tags:
  - vue/internals
  - vue/internals/research
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.6.0-rc.19"
canonical: "[[Vue Internals]]"
---

# Vue Vapor Mode vs Svelte 5 Runes

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.6.0-rc.19 · generate.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generate.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- Обе модели выбрасывают VDOM: компилятор генерирует императивные DOM-операции и точечные эффекты на конкретный узел или атрибут.
- Vue Vapor: `template()` создаёт `HTMLTemplateElement`, инстанс — `cloneNode(true)` (C++-биндинги быстрее цикла `createElement`), статический HTML поднимается строкой.
- Обновление — `renderEffect(() => setText(n0, _ctx.count))`: без `patch` и без VNode; события — `on()` + `delegateEvents`.
- `@click` компилируется в прямой мутатор `_ctx.count++`, а `ref` сохраняет `.value` — семантика JS не меняется, меняется только рендерер.
- Svelte 5 Runes: `$state()` компилятор разворачивает в `source()`/`get()` и сам снимает обёртку — DX чище, но компиляторной магии больше.

## 2. Визуализация (Mermaid)
```mermaid
graph TD
    subgraph Vue Vapor
        V_SFC["Vue SFC with ref()"] --> V_Compile(Compiler Vapor)
        V_Compile -->|No VDOM| V_JS["const t0 = template('div');\nrenderEffect(() => setText(t0, count.value))"]
    end

    subgraph Svelte 5 Runes
        S_Comp["Svelte Component with $state()"] --> S_Compile(Svelte Compiler)
        S_Compile -->|No VDOM| S_JS["let count = source(0);\neffect(() => set_text(node, get(count)))"]
    end
```

## 3. Ссылки на исходный код (Source Code References)
- Vue Vapor: [`packages/compiler-vapor/src/generate.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-vapor/src/generate.ts)
- Vue Vapor: [`packages/runtime-vapor/src/dom/template.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/template.ts)
- Канон: [[Vue Internals]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Как выглядит сгенерированный код:

**Исходный Vue SFC (Vapor):**
```vue
<script setup>
import { ref } from 'vue'
const count = ref(0)
</script>

<template>
  <button @click="count++">{{ count }}</button>
</template>
```

**Скомпилированный Vue Vapor Output:**
```javascript
import { template, on, delegateEvents, renderEffect, setText } from 'vue/vapor';

// 1. Статический шаблон поднимается (hoisted) в виде HTML-строки
const t0 = template(`<button></button>`);

export default function render(_ctx) {
  // 2. Клонирование шаблона (очень быстро через cloneNode(true))
  const n0 = t0();

  // 3. Делегирование событий (вместо addEventListener на каждый узел)
  on(n0, 'click', () => _ctx.count++);
  delegateEvents('click');

  // 4. Точечный эффект, который обновит ТОЛЬКО текст в кнопке (без VDOM diffing)
  renderEffect(() => {
    setText(n0, _ctx.count);
  });

  return n0;
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Использование `template()`**: Vue Vapor создает `HTMLTemplateElement` под капотом и использует `node.cloneNode(true)`. В браузерах клонирование DOM-дерева через C++ биндинги значительно быстрее, чем `document.createElement` в цикле.
- **Svelte vs Vue DX**: В Svelte 5 Runes (`$state()`) компилятор берет на себя распаковку `.value`, делая код более "чистым" визуально, но скрывая магию компилятора. Vue намеренно оставляет `.value` у `ref` явным, чтобы семантика JavaScript оставалась предсказуемой (мы передаем объект по ссылке, а не примитив). Vapor Mode не меняет семантику JS, он меняет только рендерер.
