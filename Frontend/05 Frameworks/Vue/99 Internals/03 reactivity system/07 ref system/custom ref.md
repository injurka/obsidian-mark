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

# Как customRef разделяет запись и уведомление

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Reactivity in Depth]].
> Версия исходников · [Vue 3.5.47 · ref.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts). Примеры показывают поведение этой версии.

## Публикация значения по подтверждению

В фильтре каталога полезно отделить ввод текста от применения фильтра. Внешний потребитель видит только опубликованную строку. Фабрика управляет тем, когда зарегистрировать чтение и когда сообщить о новом результате.

```js
import { customRef, watchSyncEffect } from 'vue'

function stagedRef(initial) {
  let draft = initial
  let published = initial
  let commit
  const value = customRef((track, trigger) => {
    commit = () => {
      if (Object.is(published, draft)) return
      published = draft
      trigger()
    }
    return {
      get() { track(); return published },
      set(next) { draft = next }
    }
  })
  return { value, commit }
}

const filter = stagedRef('')
const seen = []
const stop = watchSyncEffect(() => { seen.push(filter.value.value) })
filter.value.value = 'рюк'
filter.value.value = 'рюкзак'
filter.commit()
filter.commit()
stop()
console.log(seen)
```

Результат — `['', 'рюкзак']`. Обе записи изменяли только черновик. Первый `commit()` изменил опубликованное значение, второй обнаружил совпадение. Для самого поля ввода нужен доступ к черновику, например отдельная локальная модель формы.

## Что создаётся в ядре

Схема показывает разделение записи черновика и публикации.

```mermaid
flowchart LR
  A["new CustomRefImpl"] --> B["Создать Dep"]
  B --> C["Передать фабрике связанные track и trigger"]
  C --> D["Сохранить функции get и set"]
  D --> E["Чтение value вызывает пользовательский get"]
  D --> F["Запись value вызывает пользовательский set"]
  F --> G["Черновик"]
  G --> H["commit вызывает trigger"]
```

Конструктор создаёт `new Dep()` и вызывает фабрику с `dep.track.bind(dep)` и `dep.trigger.bind(dep)`. Геттер `value` вызывает `_get()` и сохраняет возвращённое значение в `_value`. Сеттер вызывает `_set(newVal)`. Сравнение в `commit` добавлено самим примером, ядро такой проверки за пользовательскую фабрику не делает.

## Две частые ошибки

Если забыть `track()`, первое чтение вернёт строку, но наблюдатель не получит последующее уведомление. Если создавать новый объект при каждом чтении, дочерний компонент может получить новую ссылку при любом обновлении родителя.

В реализации с задержкой вместо ручного `commit` понадобится ещё и отмена таймера. Если фабрика работает в активном scope, зарегистрируй её через `onScopeDispose`. Для отдельного сервиса верни явный метод завершения.

[[10 effect scopes]] · [[ref vs reactive internals]] · [[on cleanup]]

## Ссылки на исходный код

- [`packages/reactivity/src/ref.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/ref.ts)
- [`packages/reactivity/src/dep.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/dep.ts)
- [`packages/reactivity/src/effectScope.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/reactivity/src/effectScope.ts)
