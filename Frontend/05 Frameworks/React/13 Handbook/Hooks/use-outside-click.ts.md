# Закрытие меню при нажатии за его пределами

Меню фильтров открывается кнопкой. Сама панель может находиться в портале у конца `body`. При проверке только `button.contains(target)` нажатие внутри портала будет ошибочно закрывать меню. Обе области нужно указать явно.

```ts
import { useEffect, type RefObject } from 'react'

type Boundary = RefObject<HTMLElement | null>

export function useOutsideClick(
  refs: readonly Boundary[],
  onOutside: () => void,
  enabled = true
) {
  useEffect(() => {
    if (!enabled) return
    const handle = (event: PointerEvent) => {
      if (event.button !== 0) return
      const path = event.composedPath()
      const inside = refs.some(ref => ref.current && path.includes(ref.current))
      if (!inside && refs.some(ref => ref.current)) onOutside()
    }
    document.addEventListener('pointerdown', handle, true)
    return () => document.removeEventListener('pointerdown', handle, true)
  }, [enabled, refs, onOutside])
}
```

В компоненте кнопки и панели вызов выглядит так. Ссылки нужно назначить соответствующим DOM-элементам.

```tsx
const button = useRef<HTMLButtonElement>(null)
const panel = useRef<HTMLDivElement>(null)
const [open, setOpen] = useState(false)
const boundaries = useMemo(() => [button, panel], [])
const close = useCallback(() => setOpen(false), [])
useOutsideClick(boundaries, close, open)
```

## Когда срабатывает

Пока меню закрыто, подписки нет. После открытия слушатель на `document` получает начало нажатия в фазе захвата. Нажатие по дочерней иконке кнопки проходит через кнопку, а по содержимому портала — через панель. Оба пути считаются внутренними. При закрытии, смене зависимостей или размонтировании React снимает слушатель с тем же флагом захвата.

`pointerdown` учитывает мышь, перо и касание и возникает до завершения клика. При перетаскивании важна точка начала жеста. Для закрытого Shadow DOM передай ссылку на хост. Этот вариант рассчитан на один документ. Для клавиатуры добавь обработку Escape и возвращение фокуса на кнопку при таком закрытии.

[[Hooks]] · [[02 useEffect & useLayoutEffect]] · [MDN · composedPath](https://developer.mozilla.org/en-US/docs/Web/API/Event/composedPath)
