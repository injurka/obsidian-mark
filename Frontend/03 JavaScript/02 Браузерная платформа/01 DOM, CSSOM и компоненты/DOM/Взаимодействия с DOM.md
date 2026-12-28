# От клика по значку к строке списка

Если кнопки создаются заново при каждом фильтре, подпишитесь на стабильный контейнер. Всплытие доставит к нему и события от новых кнопок.

```js
const list = document.createElement('ul')
const events = new AbortController()
list.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest('button[data-remove]')
  if (!button || button.closest('ul') !== list) return
  button.closest('li')?.remove()
}, { signal: events.signal })
list.innerHTML = '<li>Сумка <button data-remove><span>Удалить</span></button></li>'
list.querySelector('span').click()
console.log(list.children.length) // 0
events.abort()
```

Цель клика — `span`. Ближайшая кнопка определяет действие, ближайший список защищает вложенные списки от чужого обработчика. В интерфейсе после удаления сфокусированной строки нужно перевести фокус на логичного соседа. Завершение подписки через `abort()` пригодится при демонтаже.

[[Тип Element]] · [[Манипуляции с документом]] · [[HTMLCollection и NodeList]]
