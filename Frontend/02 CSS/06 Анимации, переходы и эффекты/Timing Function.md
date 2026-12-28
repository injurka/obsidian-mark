# Timing Function

Два индикатора за 400 мс проходят один и тот же путь. Функция плавности переводит долю прошедшего времени в долю изменения свойства. Поэтому в середине интервала их положение может отличаться.

```css
.progress {
  transform-origin: left center;
  transform: scaleX(0);
  transition: transform 400ms linear;
}
.progress.is-full { transform: scaleX(1); }
.progress.fast-start { transition-timing-function: ease-out; }
.progress.discrete { transition-timing-function: steps(4, end); }
```

Пусть у полосы ширина 200 px. Если добавить `is-full` после первой отрисовки, через 150 мс линейная полоса займёт 75 px. Ступенчатая покажет 50 px до следующего скачка на 200 мс. У `ease-out` к этому моменту пройдено больше линейной доли.

| Функция | Когда полезна |
| --- | --- |
| `linear` | Равномерное движение |
| `ease` | Начальная функция перехода с ускорением и замедлением |
| `cubic-bezier(.2, 0, .2, 1)` | Собственная кривая для раскрытия карточки |
| `steps(4, end)` | Четыре дискретных изменения в концах интервалов |

У кубической кривой параметры идут парами `x1, y1, x2, y2`. Координаты X ограничены диапазоном от 0 до 1. Y могут выходить за него и создавать перелёт. Для реальной загрузки полоса должна следовать измеренному прогрессу данных.

[[Transitions]] · [[@keyframes и Animations]] · [MDN о функциях плавности](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/easing-function)
