# Transitions

Переход начинается, когда браузер видит изменение вычисленного значения свойства и может построить промежуточные кадры. Если указать `transition` только на `:hover`, карточка поднимется плавно, а после ухода курсора мгновенно вернётся назад.

```css
.card { border: 1px solid #cbd5e1; }
.card:is(:hover, :focus-within) { border-color: #1d4ed8; }

@media (prefers-reduced-motion: no-preference) {
  .card {
    transition: transform 180ms ease-out, border-color 120ms linear 40ms;
  }
  .card:is(:hover, :focus-within) { transform: translateY(-4px); }
}
```

Здесь список переходов объявлен в базовом состоянии, поэтому работает и возврат. Рамка начнёт меняться через 40 мс и закончит через 160 мс от начала. Подъём займёт 180 мс. Когда фокус остаётся внутри, уход курсора не меняет целевое состояние.

## Как разобрать запись

В `border-color 120ms linear 40ms` по порядку указаны `transition-property`, `transition-duration`, `transition-timing-function` и `transition-delay`. Первая величина времени всегда означает длительность, вторая — задержку. Исходная длительность равна `0s`.

Явный список свойств защищает от неожиданного перехода размеров, если позже у карточки появится другая ширина. Контур фокуса самой кнопки оставьте мгновенным.

[[Timing Function]] · [[Focus Styles]] · [MDN о transition](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/transition)
