# DocumentFragment · Сборка списка вне страницы

Фрагмент удобен, когда один этап готовит группу элементов, а другой заменяет содержимое списка одним вызовом.

```js
const list = document.createElement('ul')
const batch = document.createDocumentFragment()
for (const name of ['Рюкзак', 'Чехол']) {
  const li = document.createElement('li')
  li.textContent = name
  batch.append(li)
}
list.replaceChildren(batch)
console.log(list.children.length, batch.children.length) // 2 0
```

При вставке перемещаются дочерние элементы, сам фрагмент остаётся пустым. Для повторного использования шаблона клонируйте `template.content`. Выигрыш во времени зависит от реальной нагрузки, а ясность границы сборки полезна даже для двух строк.

У такого узла `nodeType === 11`. [[Тип Node]] · [[DOM]] · [MDN · DocumentFragment](https://developer.mozilla.org/en-US/docs/Web/API/DocumentFragment)
