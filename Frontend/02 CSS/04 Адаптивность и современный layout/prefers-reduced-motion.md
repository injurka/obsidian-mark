# Как сохранить обратную связь без перемещения

Кнопка «Добавить в избранное» сообщает о выборе цветом, контуром и коротким увеличением. При системной настройке уменьшения движения полезно убрать увеличение, сохранив понятное состояние даже без анимации.

```html
<button class="product__save" type="button" aria-pressed="false">
  В избранное
</button>
```

```css
.product__save[aria-pressed="true"] {
  background: #d7eddf;
  color: #103b26;
  box-shadow: inset 0 0 0 3px currentColor;
}
.product__save[aria-pressed="true"]::before { content: "✓ "; }

@media (prefers-reduced-motion: no-preference) {
  .product__save { transition: transform 160ms ease-out; }
  .product__save[aria-pressed="true"] { transform: scale(1.04); }
}
```

При нажатии приложение переключает `aria-pressed`. Для проверки достаточно изменить атрибут в инспекторе. При значении `true` галочка и внутренняя рамка появляются в обоих режимах. Увеличение включается только при `no-preference`. Если медиазапрос неизвестен браузеру, состояние всё равно видно.

## Когда движение уже есть на странице

В существующем проекте его можно ограничить адресно.

```css
@media (prefers-reduced-motion: reduce) {
  .product__photo { transition: none; }
  .product:hover .product__photo { transform: none; }
  html { scroll-behavior: auto; }
}
```

Одно лишь отключение перехода оставляет скачок масштаба в конечное состояние. Проверь и само преобразование. Если логика кнопки ждёт `transitionend`, при отключении перехода событие может не наступить. Записывай выбор в момент действия и используй эффект как дополнительную индикацию.

Переключи эмуляцию `reduce` в браузере, затем повтори выбор клавиатурой. Проверь, что фокус и состояние видны одновременно.

[[Анимации и доступность]] · [[Reduced Motion]] · [[Transitions]] · [[Focus Styles]]

[MDN · prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
