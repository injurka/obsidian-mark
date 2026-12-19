---
type: note
tags:
  - vue/reactivity
  - vue/reactivity/system
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# customRef & triggerRef

Создаёт пользовательский ref-объект с возможностью явно контролировать отслеживание зависимостей и управлять вызовом обновлений.

## Тип

```ts
function customRef<T>(factory: CustomRefFactory<T>): Ref<T>

type CustomRefFactory<T> = (
  track: () => void,
  trigger: () => void
) => {
  get: () => T
  set: (value: T) => void
}
```

## Подробности

`customRef()` ожидает функцию-фабрику, которая получает в качестве аргументов функции `track` и `trigger` и должна возвращать объект с методами `get` и `set`.

В общем случае `track()` следует вызывать внутри `get()`, а `trigger()` - внутри `set()`. Однако вы имеете полный контроль над тем, когда их следует вызывать и следует ли вызывать вообще.

##  Базовый пример

Создание `debounce` ref-объекта, который обновляет значение только по истечении определенного времени после последнего вызова set:

```ts
import { customRef } from 'vue'

export function useDebouncedRef<T>(initialValue: T, delay: number = 200) {
  let timeout: ReturnType<typeof setTimeout>

  return customRef<T>((track, trigger) => {
    let innerValue: T = initialValue;
    
    return {
      get() {
        track()
        return innerValue
      },
      set(newValue: T) {
        clearTimeout(timeout)
        timeout = setTimeout(() => {
          innerValue = newValue
          trigger()
        }, delay)
      }
    }
  })
}
```

### Использование в компоненте:

```vue
<script setup>
import { useDebouncedRef } from './debounced-ref'
const debouncedValue = useDebouncedRef<string>('initial value', 300)

</script>

<template>
  <input v-model="debouncedValue" />
</template>
```

Схема: debounce-ref обновляет читателей только после паузы, а не на каждый set.

```mermaid
sequenceDiagram
  participant U as v-model input
  participant R as customRef
  participant T as setTimeout
  participant E as Эффект-читатель
  U->>R: set(newValue)
  R->>T: clearTimeout и новый таймер
  Note over R: innerValue ещё старое
  T->>R: по истечении delay
  R->>R: innerValue = newValue
  R->>E: trigger()
  E->>R: get()
  R->>E: track() и новое значение
```

## Связанное

- [[Reactivity System]]
- [[ref & shallowRef]]
- [[Effect Scope & onScopeDispose]]
- [[computed]]
