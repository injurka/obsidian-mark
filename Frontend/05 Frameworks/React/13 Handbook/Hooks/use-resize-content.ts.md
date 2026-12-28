# Ширина контейнера в React

При открытии боковой панели ширина списка меняется, даже если окно осталось прежним. Передаём элемент через callback ref, чтобы при замене узла подписка перешла на новый.

```ts
import { useEffect, useState } from 'react'

export function useResizeContent() {
  const [node, setNode] = useState<HTMLElement | null>(null)
  const [width, setWidth] = useState<number | null>(null)

  useEffect(() => {
    setWidth(null)
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])

  return { ref: setNode, width }
}
```

Верните `ref` на контейнер через `<section ref={ref}>`. До замера ширина неизвестна. Позже это ширина содержимого без рамки и padding. Изменение ширины самого наблюдаемого узла в ответ на каждый замер может создать цикл. Для чисто визуальной перестройки списка достаточно [[Container Queries (@container)]].

[ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) · [[02 useEffect & useLayoutEffect]]

## Что происходит при замене узла

```tsx
function ProductList() {
  const { ref, width } = useResizeContent()
  return (
    <section ref={ref}>
      <output>{width === null ? 'Измеряем…' : width + ' px'}</output>
    </section>
  )
}
```

1. React передаёт DOM-узел в `ref`. Когда меняется `node`, эффект создаёт наблюдатель и вызывает `observe`.
2. Для обычного HTML-блока шириной 320 px с `box-sizing: border-box`, рамкой 2 px и внутренними отступами 16 px первый замер даст 284 px при отсутствии полос прокрутки.
3. Замени `section` на другой узел. Перед установкой нового наблюдателя React вызовет `disconnect()` для предыдущего. Эффект сбросит сохранённый размер до следующего измерения. При размонтировании последний наблюдатель тоже отключится.

Если компонент реагирует на ресайз окна, но игнорирует открытие боковой панели, проверь, что наблюдаешь именно за изменяющимся блоком. Результат сравни с [[use-resize-window.ts]] и схемой [[Box Model]].

[[Hooks]]
