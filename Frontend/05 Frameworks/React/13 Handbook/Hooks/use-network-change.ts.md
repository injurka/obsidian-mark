# Что React знает о подключении к сети

После потери связи каталог показывает предупреждение, но оставляет кнопку повтора доступной. Значение `navigator.onLine` отражает оценку браузера. Даже при `true` запрос к серверу может завершиться ошибкой.

## Снимок и подписка

Состояние уже хранит браузер. В React 18 и новее `useSyncExternalStore` умеет читать такой источник, подписываться на изменения и отдельно задавать исходное значение для SSR.

```ts
import { useSyncExternalStore } from 'react'

type NetworkStatus = boolean | null

function subscribe(notify: () => void) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

const readStatus = (): NetworkStatus => navigator.onLine
const serverStatus = (): NetworkStatus => null

export function useNetworkChange() {
  const isOnline = useSyncExternalStore(subscribe, readStatus, serverStatus)
  return { isOnline }
}
```

```tsx
function NetworkBanner() {
  const { isOnline } = useNetworkChange()
  return isOnline === false
    ? <p role="status">Возможно, нет связи. Проверьте подключение.</p>
    : null
}
```

## От первого HTML до отключения

1. На сервере и при гидратации `null` обозначает неизвестное состояние. Предупреждение скрыто.
2. На клиенте React читает реальный снимок и при подключении подписки получает функцию очистки. Вынесенная наружу `subscribe` сохраняет ссылку при рендерах.
3. При `offline` или `online` обработчик просит React перечитать снимок. Изменение значения приводит к обновлению компонента. При отписке снимаются оба слушателя.

Если в обработчике менять только атрибут `document.documentElement`, переменная React останется прежней. Для CSS можно вывести `data-online` прямо на контейнере из текущего снимка. При тестировании меняй и значение `onLine`, и событие. Одно искусственное событие без смены снимка баннер не обновит.

[[Hooks]] · [[02 useEffect & useLayoutEffect]] · [React · useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore) · [MDN · onLine](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine)
