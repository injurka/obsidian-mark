# Логические размеры, отступы и координаты

У карточки есть полоска со стороны начала строки, а в противоположном углу стоит отметка «Новинка». Для русской версии полоска слева, для арабской — справа. Свойства `border-left` и `right` привязали бы оформление к физическим сторонам экрана.

```css
.product {
  position: relative;
  max-inline-size: 24rem;
  border-inline-start: .25rem solid teal;
  padding-block: 1rem;
  padding-inline: 1.25rem;
}

.product__badge {
  position: absolute;
  inset-block-start: .5rem;
  inset-inline-end: .5rem;
}

.product__title { padding-inline-end: 6rem; }
```

Вставь в карточку `<span class="product__badge">Новинка</span>`. Укажи `dir="rtl"` у `article`, затем верни `dir="ltr"`. Полоска и метка поменяют стороны. Место для метки в заголовке тоже переместится. При более длинном переводе лучше расположить метку рядом с заголовком через flex с переносом.

## Как определить стороны

Направление строки задаёт ось **inline**, направление перехода к следующей строке — **block**.

| Режим | `inline-start` | `block-start` | `inline-size` |
| --- | --- | --- | --- |
| `horizontal-tb`, LTR | слева | сверху | ширина |
| `horizontal-tb`, RTL | справа | сверху | ширина |
| `vertical-rl`, LTR | сверху | справа | высота |

Если к `padding-left: 2rem` позже добавить `padding-inline-start: 1rem`, при LTR правила будут конкурировать за левое значение. В RTL появятся отступы с обеих сторон. Ищи такие сочетания в вычисленных стилях при проверке локализации.

Для выреза экрана физическая сторона важна сама по себе. Переменная `safe-area-inset-left` относится именно к левому краю независимо от языка.

[[Positioning]] · [[Safe Area Insets]] · [[Box Model]]

[MDN · Logical Properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Logical_properties_and_values/Margins_borders_padding)
