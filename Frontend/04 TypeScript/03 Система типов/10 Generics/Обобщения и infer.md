---
sysname: higher-order-generics-related
---

# Обобщения и infer

В [[Generics|обобщённой функции]] тип часто выводится из переданного значения. В [[Conditional Types|условном типе]] можно взять существующий контракт и извлечь из него нужный фрагмент с помощью [[infer]].

```ts
type Page<T> = { items: readonly T[], total: number }
type ItemOf<P> = P extends Page<infer Item> ? Item : never

type Users = Page<{ id: string }>
type User = ItemOf<Users>          // { id: string }
type Invalid = ItemOf<number>      // never
```

Здесь `Item` появляется только при сопоставлении с `Page`. Если на входе заведомо есть массив `items`, тот же элемент доступен напрямую через `Users["items"][number]`. Условное сопоставление удобно, когда входной тип может иметь другую форму.

[[Generic Inference|Вывод при вызове]] · [[Higher Order Generics|Функции высшего порядка]] · [[Операторы типов]]

[TypeScript Handbook · Inferring Within Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html#inferring-within-conditional-types)
