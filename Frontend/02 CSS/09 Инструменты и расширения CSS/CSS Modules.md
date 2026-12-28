# CSS Modules

Каталог и корзина оба используют имя `.price`, но по-разному оформляют сумму. CSS Modules позволяет оставить короткие локальные имена в каждом файле. Сборщик выдаёт таблицу соответствий между именами в исходнике и классами в документе.

```css
/* Card.module.css */
.price { font-weight: 700; }
.sale { color: var(--price-sale, #9f1239); }
```

```js
import styles from "./Card.module.css";

const price = document.createElement("strong");
price.className = [styles.price, styles.sale].join(" ");
price.textContent = "2 490 ₽";
document.querySelector(".card")?.append(price);
```

При наличии `.card` на странице появится выделенная цена. Сборщик с поддержкой CSS Modules преобразует локальные имена в уникальные классы. Точный формат зависит от настройки. Строка `"price"` в JavaScript напрямую не получит этот локальный стиль.

## Границы изоляции

Глобальное правило `strong { font-size: 2rem }` по-прежнему может повлиять на цену. Наследование и каскад сохраняются, а переменные темы приходят от родителей. Даже селектор `strong` в модуле сам по себе не получает локального класса. Ограничивайте его явно, например `.card strong`.

[[Каскад]] · [[Сравнение подходов к стилизации]] · [Описание CSS Modules](https://github.com/css-modules/css-modules)
