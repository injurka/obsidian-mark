# Reduced Motion

При наведении на фото оно плавно увеличивается. Для человека с чувствительностью к движению лучше оставить спокойное выделение карточки. Начните со статического состояния, затем добавьте движение тем, кто не запросил его уменьшение.

```css
.card { border: 1px solid #cbd5e1; }
.card:is(:hover, :focus-within) { border-color: #1d4ed8; }
.photo-frame { overflow: hidden; }

@media (prefers-reduced-motion: no-preference) {
  .photo-frame img { transition: transform 180ms ease-out; }
  .card:is(:hover, :focus-within) .photo-frame img {
    transform: scale(1.04);
  }
}
```

При `reduce` изменится только рамка. При `no-preference` фотография дополнительно увеличится внутри рамки. Если оставить `transform` снаружи и поменять только длительность на ноль, изображение будет резко менять масштаб.

## Что ещё проверить

В DevTools эмулируйте оба значения `prefers-reduced-motion` и смените настройку на открытой странице. Проверьте прокрутку, переключение галереи и появление подтверждения покупки. У JS-анимаций может быть отдельный источник движения, который нужно учитывать через `matchMedia`. Функциональный результат не должен зависеть от завершения анимации.

[[prefers-reduced-motion]] · [[Анимации и доступность]] · [MDN о настройке движения](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
