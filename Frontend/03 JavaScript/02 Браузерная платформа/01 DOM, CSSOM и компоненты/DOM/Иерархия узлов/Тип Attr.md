# Attr · Наличие атрибута и текущее состояние

Значение поля после редактирования и записанное в HTML значение могут отличаться. Первое находится в свойстве, исходное доступно через атрибут.

```js
const input = document.createElement('input')
input.setAttribute('value', 'Рюкзак')
input.value = 'Сумка'
const attr = input.getAttributeNode('value')
console.log(attr.value, input.value) // Рюкзак Сумка
console.log(attr.ownerElement === input) // true
console.log(input.childNodes.length) // 0
```

Атрибут связан с элементом через `ownerElement`. Для прикладного кода обычно достаточно `getAttribute` и `hasAttribute`. Булев атрибут `disabled="false"` всё равно присутствует. Для выключения блокировки задайте `input.disabled = false`.

У такого узла `nodeType === 2`. [[Тип Node]] · [[DOM]] · [MDN · Attr](https://developer.mozilla.org/en-US/docs/Web/API/Attr)
