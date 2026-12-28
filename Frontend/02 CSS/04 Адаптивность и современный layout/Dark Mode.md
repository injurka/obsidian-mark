# Тёмная тема с явным выбором пользователя

Покупатель выбрал светлую тему каталога, хотя система работает в тёмной. В карточке светлый фон, но поле количества осталось тёмным. У этой ошибки два источника. Палитру интерфейса задают авторские стили, а для встроенных элементов управления браузеру нужна информация о подходящей схеме.

## Три состояния одного атрибута

У `<html>` нет `data-theme` в режиме «Как в системе». В двух ручных режимах приложение ставит `data-theme="light"` или `data-theme="dark"`.

```css
:root {
  color-scheme: light;
  --surface: #fff;
  --ink: #172433;
  --edge: #687485;
}

@supports (color: light-dark(white, black)) {
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme]) { color-scheme: dark; }
  }
  :root[data-theme="dark"] { color-scheme: dark; }
  :root {
    --surface: light-dark(#fff, #172433);
    --ink: light-dark(#172433, #f3f6fa);
    --edge: light-dark(#687485, #a4b8cb);
  }
}

.product {
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--edge);
}
```

`light-dark()` выбирает цвет по используемой схеме элемента. Атрибут `data-theme="light"` исключает корневой элемент из селектора автоматического режима, и сохраняется исходная светлая схема. Когда схема изменится, браузер сможет подобрать оформление поля ввода и полос прокрутки.

## Проверка на старом движке

Если `light-dark()` недоступен, карточка сохранит светлую схему во всех режимах. Для поддержки переключения в таких браузерах замени весь блок `@supports` правилами с явными цветами.

```css
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
    color-scheme: dark;
    --surface: #172433;
    --ink: #f3f6fa;
    --edge: #a4b8cb;
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --surface: #172433;
  --ink: #f3f6fa;
  --edge: #a4b8cb;
}
```

Проверь системную и обе ручные темы. Переключи системную настройку в каждом режиме. Измениться должен только автоматический. Сверь цену, неактивную кнопку, рамку поля и видимость клавиатурного фокуса.

[[prefers-color-scheme]] · [[Темизация]] · [[Контраст и цвет]]

[MDN · Dark Mode](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme)
