# Document · Вход в дерево страницы

Внутри iframe или при разборе строки у приложения может быть несколько документов. Создавайте новые элементы через документ, которому принадлежит контейнер. Тогда их исходное окружение соответствует месту вставки.

```js
const preview = new DOMParser().parseFromString('<main>Каталог</main>', 'text/html')
const root = preview.querySelector('main')
const badge = root.ownerDocument.createElement('span')
badge.textContent = ' • обновлено'
root.append(badge)
console.log(preview.body.textContent) // Каталог • обновлено
```

Основной экран остался прежним. Изменения произошли во втором дереве. Вставка узла в другую страницу меняет место его нахождения. Для независимой копии можно использовать `document.importNode(root, true)`.

У такого узла `nodeType === 9`. [[Тип Node]] · [[DOM]] · [MDN · Document](https://developer.mozilla.org/en-US/docs/Web/API/Document)
