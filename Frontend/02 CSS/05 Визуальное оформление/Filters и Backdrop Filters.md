# Filters и Backdrop Filters

На фотографии распроданного товара нужно приглушить цвета, сохранив читаемую подпись поверх изображения. Выбор элемента определяет, какие пиксели изменятся.

```css
.photo-wrap { position: relative; }
.sold-out .photo-wrap img {
  filter: grayscale(1) brightness(.8);
}
.photo-wrap .badge {
  position: absolute;
  inset: auto .75rem .75rem;
  padding: .5rem;
  color: white;
  background: #111827;
}
@supports (backdrop-filter: blur(6px)) {
  .photo-wrap .badge {
    background: rgb(17 24 39 / 85%);
    backdrop-filter: blur(6px);
  }
}
```

Здесь `img` и метка «Нет в наличии» лежат рядом внутри `.photo-wrap`. `filter` сначала обесцвечивает фото, затем снижает яркость. Если перенести его на общий контейнер, он обработает и вложенную метку.

`backdrop-filter` у метки размывает то, что видно сквозь неё, в пределах доступного фона. Буквы остаются резкими. Полностью непрозрачная заливка скроет эффект. Без поддержки размытия останется сплошной тёмный фон.

## Когда стоит упростить эффект

Размытие большой площади на движущемся фоне может требовать дорогой отрисовки. Сравните два прохода прокрутки в [[Performance Tab]] с эффектом и без него. Если на карточках видна лишь небольшая разница, сплошная заливка предсказуемее по стоимости и контрасту.

[[Фоны]] · [[Как CSS влияет на рендеринг]] · [MDN о backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter)
