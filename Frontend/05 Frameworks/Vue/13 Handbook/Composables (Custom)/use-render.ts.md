---
type: note
tags:
  - vue/handbook
  - vue/handbook/composables
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Условный рендер через h и setup

Цена рюкзака видна только после выбора варианта. В обычном шаблоне достаточно `v-if`. Если библиотечный компонент уже собирает разметку программно, удобно выделить условие и создание узла в две функции.

## Файл use-render.ts

Достаточно зависимости `vue`. Файл содержит обычный TypeScript. Сборка JSX и доступ к внутреннему экземпляру компонента здесь не требуются.

```ts
import { defineComponent, h, type VNode } from 'vue'

export function useRender(
  isVisible: () => boolean,
  content: () => VNode
) {
  return () => isVisible() ? content() : null
}

export const PriceLine = defineComponent({
  name: 'PriceLine',
  props: {
    visible: Boolean,
    price: { type: Number, required: true }
  },
  setup(props) {
    return useRender(
      () => props.visible,
      () => h('p', { class: 'price' }, props.price + ' ₽')
    )
  }
})
```

В родительском SFC импортируй `PriceLine` из `./use-render` и передай `<PriceLine :visible="selected" :price="4900" />`, где `selected` — логический флаг выбора.

## Что увидит Vue

`setup` вызывается при создании экземпляра и возвращает функцию рендера. При её выполнении Vue читает `props.visible`. Если флаг ложный, возвращается `null`, а DOM-элемент цены отсутствует. При истинном флаге вызывается `content()` и создаётся новый VNode абзаца. Именно тогда рендер читает цену.

Если передать в помощник сразу `props.visible` вместо функции чтения, зафиксируется исходное значение. Если заранее создать один VNode и использовать его одновременно в нескольких местах, нарушится требование уникальности узлов дерева. Фабрика `() => h(...)` решает обе задачи для содержимого.

## Проверка и очистка

Начни с `visible: true` и цены 4900. Затем скрой строку, измени цену на 5100 и снова покажи. После обновления DOM появится «5100 ₽». При проверке кода через тест дождись `await nextTick()` после смены состояния.

Подписки на прочитанные props принадлежат эффекту рендера компонента. Vue завершит его при размонтировании. В помощнике нет таймеров или слушателей. Присваивать `vm.render` через `getCurrentInstance()` не нужно, потому что возврат функции из `setup` входит в публичный API.

[[Render Function]] · [[h() function]] · [[render effect setup]] · [[Composables (Vue Custom)]] · [Vue · функции рендера](https://vuejs.org/guide/extras/render-function.html)
