# CDATASection · Литеральный текст в XML

В XML описание может содержать сравнение и амперсанд. Секция CDATA сохраняет эти символы в тексте без интерпретации как разметки.

```js
const source = '<rule><![CDATA[price < 50 && stock > 0]]></rule>'
const xml = new DOMParser().parseFromString(source, 'application/xml')
const child = xml.documentElement.firstChild
console.log(child.nodeType) // 4
console.log(child.data)     // price < 50 && stock > 0
```

Для обычного HTML используйте `createTextNode` или `textContent`. Метод `createCDATASection` предназначен для XML-документов. Последовательность `]]>` закрывает секцию, поэтому в данных одной секции она недопустима.

У такого узла `nodeType === 4`. [[Тип Node]] · [[DOM]] · [MDN · CDATASection](https://developer.mozilla.org/en-US/docs/Web/API/CDATASection)
