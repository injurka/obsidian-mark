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

# Когда выполняется очистка наблюдателя

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · watch.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts). Примеры показывают поведение этой версии.

## Предыдущая работа должна закончиться перед новой

```js
import { ref, watch, onWatcherCleanup } from 'vue'

const id = ref('42')
const log = []
const stop = watch(id, (value, old, onCleanup) => {
  log.push('start ' + value)
  onCleanup(() => log.push('close ' + value))
  onWatcherCleanup(() => log.push('cancel ' + value))
}, { immediate: true, flush: 'sync' })
id.value = '43'
stop()
console.log(log)
```

Сначала появляется `start 42`. При переходе на 43 срабатывают обе очистки для 42, затем `start 43`. Остановка вызывает две последние очистки для 43. В версии 3.5.47 обработчики в этом примере выполняются в порядке регистрации.

## Где проходит граница watch

Схема показывает очистка предыдущего запуска при изменении результата.

```mermaid
sequenceDiagram
  participant J as Задача наблюдателя
  participant E as Эффект источника
  participant C as Очистки
  participant F as Callback
  J->>E: Прочитать новое значение
  E-->>J: Вернуть результат
  alt Нужен новый callback
    J->>C: Завершить прошлый вызов
    J->>F: Передать новое и старое значения
    F->>C: Зарегистрировать следующие очистки
  else Результат стабилен
    J->>J: Сохранить текущую работу
  end
```

У `watch(source, cb)` сначала выполняется `effect.run()` для чтения источника. Затем проверяются изменение, глубокий режим, принудительное уведомление и первый немедленный запуск. Когда callback действительно нужен, сначала выполняются прежние очистки, затем новый callback. У `watchEffect` очистка встроена в геттер перед повторным запуском тела.

Функции хранятся в `cleanupMap` по ключу эффекта. При регистрации добавляется очередной обработчик. После вызова набор удаляется. Финальное завершение проходит через `effect.onStop`.

## Что учитывать при await

`onWatcherCleanup` использует текущий `activeWatcher`. Зарегистрируй отмену синхронно, до первого `await`. Аргумент `onCleanup` уже связан с конкретным эффектом. Даже с ним откладывать регистрацию опасно, поскольку предыдущий запуск может устареть во время ожидания.

```ts
watch(id, async (value, _old, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    const response = await fetch('/api/products/' + value, {
      signal: controller.signal
    })
    if (!response.ok) throw new Error('Ошибка каталога')
    const product = await response.json()
    if (!controller.signal.aborted && id.value === value) show(product)
  } catch (error) {
    if (!controller.signal.aborted && id.value === value) report(error)
  }
})
```

`show` и `report` здесь функции приложения. Проверка сигнала отличает старый запрос A от нового A при быстром переходе A → B → A. Одного сравнения идентификаторов для этого недостаточно.

[[watch api scheduler]] · [[10 effect scopes]] · [[12 memory leaks prevention]]

## Ссылки на исходный код

- [`packages/reactivity/src/watch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/watch.ts)
- [`packages/reactivity/src/effect.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effect.ts)
- [`packages/runtime-core/src/apiWatch.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-core/src/apiWatch.ts)
