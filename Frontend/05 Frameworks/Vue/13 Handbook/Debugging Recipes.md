---
type: note
tags:
  - vue/handbook
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Debugging Recipes

Подобно `computed()`, наблюдатели также поддерживают опции `onTrack` и `onTrigger` для отладки поведения наблюдателя:

>Component.vue

```ts
<script setup>
watch(source, callback, {
  onTrack(e) {
    debugger
  },
  onTrigger(e) {
    debugger
  },
})

watchEffect(callback, {
  onTrack(e) {
    debugger
  },
  onTrigger(e) {
    debugger
  },
})
</script>
```

- `onTrack` будет вызван, когда реактивное свойство или ссылка отслеживается как зависимость.

- `onTrigger` будет вызван, когда обратный вызов наблюдателя будет вызван мутацией зависимости.

Обратные вызовы получают событие отладчика, содержащее информацию о зависимости. Если поместить внутри обратного вызова оператор `debugger`, можно интерактивно проверить зависимость.

> [!INFO] Памятка
> Опции `onTrack` и `onTrigger` watcher работают только в режиме разработки.

Схема: диагностика «не обновляется» по шагам — сначала `onTrack`, потом `onTrigger`, только затем рендер.

```mermaid
flowchart TD
  A["значение изменилось, UI нет"] --> B{"onTrack сработал?"}
  B -->|"нет"| C["зависимость не прочитана в трекере"]
  C --> D["читать ref в computed, watch или render"]
  B -->|"да"| E{"onTrigger сработал?"}
  E -->|"нет"| F["мутация прошла мимо Proxy"]
  F --> G["проверить замену объекта, shallowRef и потерю реактивности"]
  E -->|"да"| H["watch сработал, причина в рендере"]
  H --> I["проверить key, v-if и кэш"]
```

## Источники
- [vue tips](https://mokkapps.de/vue-tips/debug-watcher)

## Связанное

- [[Debugging Reactivity]]
- [[watch]]
- [[watchEffect]]
- [[nextTick()]]
