# Element · Граница карточки

Клик по иконке внутри кнопки приходит с целью на вложенном узле. Чтобы определить товар, пройдите вверх от цели до ближайшего элемента с идентификатором.

```js
const item = document.createElement('article')
item.dataset.id = 'bag-28'
item.innerHTML = '<button><span>Купить</span></button>'
const icon = item.querySelector('span')
console.log(icon.closest('[data-id]').dataset.id) // bag-28
console.log(item.matches('article')) // true
```

В обработчике события проверьте `event.target instanceof Element` и принадлежность найденного элемента нужному контейнеру. `closest` может пройти выше границы конкретного списка.

У такого узла `nodeType === 1`. [[Тип Node]] · [[DOM]] · [MDN · Element](https://developer.mozilla.org/en-US/docs/Web/API/Element)
