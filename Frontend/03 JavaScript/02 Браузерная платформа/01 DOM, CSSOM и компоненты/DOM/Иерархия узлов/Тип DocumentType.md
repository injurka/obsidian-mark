# DocumentType · Режим обработки HTML

Декларация в начале HTML помогает браузеру выбрать стандартный режим. При импорте старой страницы неожиданное поведение размеров можно начать проверять с `compatMode`.

```js
const parse = source => new DOMParser().parseFromString(source, 'text/html')
const current = parse('<!doctype html><p>Текст</p>')
console.log(current.doctype.name) // html
console.log(current.compatMode)   // CSS1Compat
console.log(parse('<p>Текст</p>').compatMode) // BackCompat
```

`document.doctype` может быть `null`. Строка CSS1Compat охватывает также ограниченный режим совместимости. В новом документе ставьте `<!doctype html>` в начало исходного HTML.

У такого узла `nodeType === 10`. [[Тип Node]] · [[DOM]] · [MDN · DocumentType](https://developer.mozilla.org/en-US/docs/Web/API/DocumentType)
