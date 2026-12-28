# Окно, адрес и история переходов

BOM — традиционное название для объектов браузерного окружения. Через [[DOM]] приложение меняет текст и структуру страницы. Через [[window]], [[location]] и [[history]] оно узнаёт текущий адрес и управляет историей вкладки.

## Фильтр, который переживёт переход назад

```js
function showFilter() {
  const category = new URL(location.href).searchParams.get('category')
  console.log(category ?? 'Все категории')
}
function selectFilter(category) {
  const url = new URL(location.href)
  url.searchParams.set('category', category)
  history.pushState({ category }, '', url)
  showFilter()
}
window.addEventListener('popstate', showFilter)
showFilter()
// Вызовите selectFilter('Сумки') на своей HTTP-странице и нажмите «Назад».
// При отключении виджета выполните window.removeEventListener('popstate', showFilter).
```

`pushState` создаёт запись в истории без загрузки документа и сам не отправляет `popstate`. Поэтому сразу после выбора фильтр отображается явно. При переходе между этими записями назад или вперёд значение читается из адреса. Если нужно поправить текущую запись без дополнительного шага назад, используйте `replaceState`. В приложении с маршрутизатором меняйте адрес через его API, чтобы сохранить согласованность состояния.

[[navigator]] описывает возможности окружения, [[screen]] даёт сведения об экране, [[Fetch API]] отвечает за запросы. Доступность конкретного метода проверяйте перед вызовом.

[MDN · History API](https://developer.mozilla.org/en-US/docs/Web/API/History_API/Working_with_the_History_API)
