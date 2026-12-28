# Измерение окна без обращения к window на сервере

В каталоге нужен числовой размер области просмотра для расчёта числа заранее загружаемых элементов. У ноутбука с экраном шириной 1920 CSS-пикселей браузер может занять только половину экрана. `screen.width` в этом случае не скажет, сколько места досталось странице.

```ts
import { useEffect, useState } from 'react'

export function useResizeWindow() {
  const [width, setWidth] = useState<number | null>(null)

  useEffect(() => {
    const measure = () => setWidth(window.innerWidth)
    window.addEventListener('resize', measure)
    measure()
    return () => window.removeEventListener('resize', measure)
  }, [])

  return { width }
}
```

```tsx
function ViewportInfo() {
  const { width } = useResizeWindow()
  return <output>{width === null ? 'Измеряем…' : width + ' px'}</output>
}
```

Сервер и первый клиентский рендер показывают одну заглушку. После фиксации компонента эффект ставит слушатель и сразу измеряет окно. Без вызова `measure()` заглушка останется до первого изменения размера. В Strict Mode при дополнительной проверке эффекта старый слушатель снимается той же функцией.

## Как отличить соседние задачи

- Потяни границу окна. Показание следует за `innerWidth`, включая полосу прокрутки, если она занимает место. Для ширины без неё проверь `document.documentElement.clientWidth`.
- Открой боковую панель внутри приложения. При неизменном окне события может не быть. Если нужен размер оставшегося списка, используй [[use-resize-content.ts]].
- Для переноса кнопок обычно достаточно CSS. При частых событиях избегай тяжёлых вычислений на каждом пикселе. Если нужен только момент пересечения порога, посмотри на `matchMedia`.

[[Hooks]] · [[Media Queries]] · [MDN · innerWidth](https://developer.mozilla.org/en-US/docs/Web/API/Window/innerWidth) · [React · useEffect](https://react.dev/reference/react/useEffect)
