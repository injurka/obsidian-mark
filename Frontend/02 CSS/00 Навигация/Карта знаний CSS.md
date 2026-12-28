# От одной карточки к каталогу

Покупатель сравнивает два рюкзака. На большом экране цена и кнопка соседствуют, в узкой колонке идут друг под другом. Сначала нужна разметка, которая остаётся читаемой даже при отключении стилей.

```html
<article class="product">
  <h2 class="product__title">Рюкзак для ручной клади, 28 л</h2>
  <div class="product__actions">
    <strong class="product__price">4 900 ₽</strong>
    <button type="button" class="product__buy">Купить</button>
  </div>
</article>
```

## От какой ширины зависит кнопка

```css
.product {
  container-type: inline-size;
  padding: 1rem;
  border: 1px solid #87939e;
  border-radius: .75rem;
  color: #183143;
}
.product__title { margin: 0 0 .75rem; overflow-wrap: anywhere; }
.product__actions { display: grid; gap: .75rem; align-items: center; }
.product__buy {
  font: inherit;
  color: white;
  background: #12534a;
  border: 0;
  padding: .75rem 1rem;
}
.product__buy:focus-visible { outline: 3px solid #064faa; outline-offset: 3px; }
@container (min-width: 20rem) {
  .product__actions { grid-template-columns: minmax(0, 1fr) auto; }
}
```

При базовом размере шрифта 16 px порог равен 320 px **содержимого** карточки. Если ширина внутри рамки вместе с двумя отступами 340 px, контенту осталось 308 px. Действия будут друг под другом. При 360 px останется 328 px, и цена окажется слева от кнопки. Ширина окна в этих двух случаях может быть одинаковой.

![[fe-product-container.png]]

*Chrome 159, один экран и две ширины содержимого.* Слева после Tab видна внешняя рамка кнопки. Справа то же правило `@container` переводит действия в один ряд. Для сравнения добавлены фон и подписи, шрифт заголовка уменьшен до 20 px. В инспекторе сравните `grid-template-columns` у двух блоков действий.

## Как читать код по слоям

1. **Выбор правила.** [[Синтаксис CSS]] → [[Селекторы]] → [[Каскад]] → [[Наследование]]. Почему заголовок получает цвет карточки, а кнопка имеет свой?
2. **Расчёт ширины.** [[Box Model]] → [[Logical Properties]] → [[CSS Grid]]. Что произойдёт при длинном названии?
3. **Условия.** [[Media Queries]] и [[Container Queries (@container)]] отвечают за разные размеры. Если вынести форму в модальное окно, компонент сохраняет свои правила.
4. **Состояния.** [[Псевдоклассы]] → [[Focus Styles]] → [[Reduced Motion]]. Для акцента при наведении стоит учитывать клавиатуру и сенсорный ввод.
5. **Несколько экранов.** [[CSS-переменные (Custom Properties)]] → [[Design Tokens]] → [[Темизация]]. Когда кнопок становится много, задайте общие цвета, сохранив у компонента собственную раскладку.

[[CSS]] · [[Глоссарий CSS]]
