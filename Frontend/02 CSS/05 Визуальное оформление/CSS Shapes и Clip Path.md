# CSS Shapes и Clip Path

Круглое фото товара в описании создаёт две задачи. Нужно обрезать само изображение по окружности и разрешить строкам текста занять свободные углы вокруг него. Для каждой задачи есть своё свойство.

```html
<div class="story">
  <img src="cup.webp" alt="Вид чашки сверху">
  <p>Широкий край позволяет рассмотреть рисунок глазури. Каждая чашка расписана вручную и немного отличается от соседней.</p>
</div>
```

```css
.story { display: flow-root; }
.story img {
  float: left;
  width: 8rem;
  height: 8rem;
  object-fit: cover;
  clip-path: circle(50%);
  shape-outside: circle(50%);
  shape-margin: .75rem;
}
```

`clip-path` скрывает углы картинки, но её прямоугольная область в раскладке сохраняется. `shape-outside` задаёт форму обтекания для плавающего элемента. У верхнего и нижнего краёв круга помещается больше текста, чем в середине. `shape-margin` оставляет зазор.

## Как увидеть разницу

Если убрать `shape-outside`, текст обогнёт квадрат. Если оставить только обтекание и убрать `clip-path`, углы изображения могут оказаться под текстом. В обычной сетке без `float` останется видимая обрезка, а обтекания строк по контуру не будет.

[[Изображения и object-fit]] · [MDN о shape-outside](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/shape-outside) · [MDN о clip-path](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/clip-path)
