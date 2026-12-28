# Text · Обновление части подписи

Сохраните ссылку на изменяемую часть подписи. Если перезаписать текст всего контейнера, браузер удалит вместе со старой строкой и вложенную разметку.

```js
const badge = document.createElement('span')
const count = document.createTextNode('2')
const unit = document.createElement('small')
unit.textContent = ' шт.'
badge.append(count, unit)
count.data = '12'
console.log(badge.textContent, unit.parentNode === badge) // 12 шт. true
```

Вставленный текст воспринимается буквально. Угловые скобки в названии товара остаются символами. При слиянии соседних текстовых узлов через `normalize()` старые ссылки на поглощённые узлы могут указывать уже за пределы дерева.

У такого узла `nodeType === 3`. [[Тип Node]] · [[DOM]] · [MDN · Text](https://developer.mozilla.org/en-US/docs/Web/API/Text)
