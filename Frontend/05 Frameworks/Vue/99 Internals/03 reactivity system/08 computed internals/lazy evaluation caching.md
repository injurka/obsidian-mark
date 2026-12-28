---
type: internal
tags:
  - vue/internals
  - vue/internals/reactivity
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Reactivity in Depth]]"
---

# Когда геттер computed действительно запускается

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · computed.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts). Примеры показывают поведение этой версии.

## Пересчёт по требованию

```js
import { computed, ref } from 'vue'

const amount = ref(4900)
const other = ref(0)
let calls = 0
const formatted = computed(() => {
  calls++
  return amount.value + ' ₽'
})
console.log(calls)
console.log(formatted.value, formatted.value, calls)
other.value++
console.log(formatted.value, calls)
amount.value = 5000
amount.value = 5100
console.log(calls)
console.log(formatted.value, calls)
```

До первого чтения счётчик равен нулю. Два чтения подряд дают один запуск. Изменение постороннего ref не требует нового результата. Даже после двух записей суммы счётчик остаётся равен 1 до следующего чтения, которое вернёт «5100 ₽» и увеличит его до 2.

## Последовательность быстрых проверок

Схема показывает проверки перед выполнением геттера computed.

```mermaid
flowchart TD
  A["Чтение value и dep.track"] --> B{"Активно отслеживается и нет DIRTY?"}
  B -->|Да| H["Вернуть сохранённый результат"]
  B -->|Нет| C["Снять DIRTY"]
  C --> D{"Совпадает globalVersion?"}
  D -->|Да| H
  D -->|Нет| E["Запомнить новую глобальную версию"]
  E --> F{"Вне SSR уже вычислялось и входы чистые?"}
  F -->|Да| H
  F -->|Нет| G["Собрать зависимости и вычислить результат"]
  G --> H
```

В геттере `ComputedRefImpl.value` сначала регистрируется чтение через `this.dep.track()`. Затем выполняется `refreshComputed(this)`. Если получена связь с внешним читателем, её версия **после** проверки обновляется до `this.dep.version`. Иначе первый результат мог бы сразу выглядеть устаревшим.

У вычисления без внешних подписчиков остаются записи о прочитанных источниках. После изменения глобальной версии ядро может сравнить их локальные версии. Если на вычисление подписан активный наблюдатель, возможен более ранний выход по сочетанию `TRACKING` и отсутствия `DIRTY`.

## Что меняется на сервере

В SSR пропускается обычная дополнительная проверка чистоты уже вычисленных зависимостей. Быстрый путь при совпадении глобальной версии сохраняется. При расчёте нового значения `computed.fn` получает предыдущее `_value`. После выполнения восстанавливаются прежний подписчик и режим сбора зависимостей.

Счётчик вызовов здесь используется только для наблюдения. Прикладной геттер должен быть без побочных эффектов. Запись в хранилище или запрос к API нельзя привязывать к числу обращений к `computed.value`.

[[computed in vue 3.4]] · [[03 linked list subscribers]] · [[04 version counting]]

## Ссылки на исходный код

- [`packages/reactivity/src/computed.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/computed.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
