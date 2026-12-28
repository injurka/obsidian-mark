# Scroll-driven Animations

На длинной странице каталога линия вверху показывает пройденную часть страницы. У отдельной карточки при входе в область просмотра слегка увеличивается фото. Для этих эффектов нужны разные шкалы прогресса.

```css
@keyframes grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes reveal { from { transform: scale(.96); } to { transform: scale(1); } }

.reading-line { display: none; }
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: scroll(root block)) {
    .reading-line {
      display: block;
      position: fixed;
      inset: 0 0 auto;
      height: 3px;
      background: #1d4ed8;
      transform-origin: left;
      animation: grow auto linear both;
      animation-timeline: scroll(root block);
    }
  }
  @supports (animation-timeline: view()) and (animation-range: entry 0% entry 100%) {
    .card img {
      animation: reveal auto linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 100%;
    }
  }
}
```

`scroll(root block)` привязывает линию к прокрутке корневого контейнера по блочной оси. На середине пути линия заполнена наполовину. Для этого нужен реальный диапазон прокрутки. `view()` отслеживает сам элемент в ближайшей области прокрутки. Интервал `entry` ограничивает движение фазой входа фото. Обратная прокрутка разворачивает эффект.

Запись `animation` сбрасывает `animation-timeline`. Сначала задайте анимацию, затем шкалу и диапазон. При отсутствии поддержки останется обычное фото без декоративного индикатора.

[[Анимации CSS]] · [[Reduced Motion]] · [MDN о шкалах](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-timeline) · [Диапазон анимации](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-range)
