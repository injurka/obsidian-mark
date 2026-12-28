# SVG и Canvas

Иконке пункта выдачи нужны чёткие контуры при любом масштабе. График с тысячами обновляемых точек может быть удобнее рисовать заново по данным. В первом случае пригодится SVG, во втором стоит сравнить производительность SVG и Canvas на реальной нагрузке.

## Как браузер хранит рисунок

| Свойство | Встроенный SVG | Canvas 2D |
| --- | --- | --- |
| Модель | Фигуры и пути в DOM | Растровая поверхность и команды рисования |
| Изменение цвета | CSS или атрибуты фигуры | Повторное рисование нужной области |
| События | Можно подписаться на отдельную фигуру | Нужно определять попадание по координатам |
| Масштабирование | Геометрия в координатах `viewBox` | Нужно учитывать размер буфера и плотность пикселей |
| Альтернатива для чтения | Подпись, описание или текст вокруг | Текстовое представление данных, доступные элементы управления |

## SVG внутри кнопки

```html
<button type="button" class="pickup">
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8" fill="currentColor" />
  </svg>
  Выбрать пункт выдачи
</button>
```

```css
.pickup { color: #17488a; }
.pickup:hover circle { fill: #0c694f; }
```

`currentColor` берёт цвет текста. CSS может переопределять презентационный атрибут `fill` на том же элементе. Когда у дочернего пути задан собственный `fill`, смена унаследованного цвета родителя может ничего не изменить. Внешний файл в `img` также недоступен для обычных CSS-селекторов страницы. Для декоративного фона подходит `background-image`.

## Canvas с учётом плотности экрана

```html
<canvas id="sales" width="300" height="100" aria-label="Продажи по дням" role="img"></canvas>
<p>Продажи за три дня — 12, 16 и 9 заказов.</p>
```

```js
const canvas = document.querySelector('#sales')
const ratio = window.devicePixelRatio || 1
canvas.style.width = '300px'
canvas.style.height = '100px'
canvas.width = Math.round(300 * ratio)
canvas.height = Math.round(100 * ratio)
const ctx = canvas.getContext('2d')
if (ctx) {
  ctx.scale(ratio, ratio)
  ctx.fillStyle = '#17488a'
  for (const [i, sales] of [12, 16, 9].entries()) {
    ctx.fillRect(i * 100 + 10, 100 - sales * 5, 80, sales * 5)
  }
}
```

Изменение `width` или `height` очищает рисунок и состояние контекста. После изменения размера пересчитай масштаб и нарисуй данные заново. Для фотографии сравни растровые форматы. Размер SVG зависит от сложности путей и не всегда меньше.

[MDN о fill](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/fill) · [MDN о canvas](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/canvas) · [[Canvas API]] · [[Оптимизация изображений]]
