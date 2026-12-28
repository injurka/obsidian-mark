---
type: note
tags:
  - vue/handbook
  - vue/handbook/interview
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Директива события с обновлением и очисткой

Обычную кнопку проще подключить через `@click`. Этот пример показывает, как корректно обернуть низкоуровневый слушатель DOM в директиву. Модификатор `.log` выводит тип события. Повторный рендер не должен увеличивать число вызовов.

## Файл on-custom.ts

Директива поддерживает один экземпляр `v-on-custom` на элементе. В `WeakMap` хранятся функции снятия подписки вместе с исходным именем события и ссылкой на слушатель.

```ts
import type { Directive, DirectiveBinding } from 'vue'

type Handler = (event: Event) => void
const disposers = new WeakMap<HTMLElement, () => void>()

function remove(el: HTMLElement) {
  disposers.get(el)?.()
  disposers.delete(el)
}

function install(el: HTMLElement, binding: DirectiveBinding<Handler>) {
  remove(el)
  const { arg: type, value: handler, modifiers } = binding
  if (!type || typeof handler !== 'function') return
  const listener = (event: Event) => {
    if (modifiers.log) console.log(event.type)
    handler(event)
  }
  el.addEventListener(type, listener)
  disposers.set(el, () => el.removeEventListener(type, listener))
}

export const vOnCustom: Directive<HTMLElement, Handler> = {
  mounted: install,
  updated: install,
  beforeUnmount: remove
}
```

## Подключение в компоненте

В `<script setup>` локальное имя `vOnCustom` соответствует записи `v-on-custom` в шаблоне. Дополнительная регистрация в приложении не нужна.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { vOnCustom } from './on-custom'

const count = ref(0)
function increment() { count.value++ }
</script>

<template>
  <button type="button" v-on-custom:click.log="increment">
    Нажатий {{ count }}
  </button>
</template>
```

Для Options API импортируй ту же директиву и зарегистрируй её в опциях компонента. Разметка кнопки остаётся прежней.

```ts
import { defineComponent } from 'vue'
import { vOnCustom } from './on-custom'

export default defineComponent({
  directives: { 'on-custom': vOnCustom },
  data: () => ({ count: 0 }),
  methods: {
    increment() { this.count++ }
  }
})
```

## Жизненный цикл

Схема показывает, какая подписка остаётся после каждого обновления элемента.

```mermaid
flowchart TD
  A["mounted"] --> B["Установить слушатель"]
  B --> C["Событие вызывает актуальный handler"]
  C --> D{"Что произошло с узлом?"}
  D -->|updated| E["Снять прежний слушатель по сохранённой ссылке"]
  E --> B
  D -->|beforeUnmount| F["Снять слушатель и удалить запись"]
```

В `binding.arg` приходит имя события, в `binding.value` — функция, в `binding.modifiers` — набор модификаторов. В примере `updated` намеренно перевешивает обработчик даже при неизменном аргументе. Это простой способ исключить устаревшие замыкания и учесть замену аргумента. Для часто обновляемого списка можно хранить текущую функцию в записи и менять сам DOM-слушатель только при смене типа события.

Слабая ссылка на ключ в `WeakMap` не вызывает `removeEventListener`. Когда узел остаётся доступен извне после удаления, нужна явная очистка. Во время SSR слушатель не устанавливается, поскольку DOM-хук `mounted` выполняется на клиенте.

## Проверка

Нажми два раза. Должны появиться две записи `click` и текст «Нажатий 2». Затем замени аргумент на динамический `v-on-custom:[eventName].log` и переключи `eventName` с `click` на `dblclick`. Одиночный клик больше не вызывает функцию. После размонтирования отправка события на сохранённый узел также не должна менять счётчик.

Директива не повторяет все возможности `v-on`. Для стандартных модификаторов клавиатуры, `.once` и `.stop` используй встроенную директиву.

[[Custom Directives]] · [[Directives]] · [[Arguments & Modifiers]] · [[Interview]] · [Vue · пользовательские директивы](https://vuejs.org/guide/reusability/custom-directives.html)
