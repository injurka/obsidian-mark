# Comment · Служебные границы в DOM

Комментарий позволяет отметить место вставки без видимого элемента. Например, рендерер может хранить точку, где появится результат загрузки.

```js
const row = document.createElement('div')
const end = document.createComment('end')
row.append(end)
end.before('Готово')
console.log(row.childNodes.length) // 2
console.log(row.textContent)       // Готово
console.log(end.data)              // end
```

Содержимое комментария видно при инспекции страницы. Удаление всех комментариев после серверного рендера может повредить маркеры гидратации. При обходе только элементов используйте `children`.

У такого узла `nodeType === 8`. [[Тип Node]] · [[DOM]] · [MDN · Comment](https://developer.mozilla.org/en-US/docs/Web/API/Comment)
