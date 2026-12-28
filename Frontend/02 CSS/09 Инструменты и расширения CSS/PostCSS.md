# PostCSS

PostCSS разбирает таблицу стилей в дерево узлов, передаёт его плагинам и собирает CSS обратно. Конкретную операцию выбирает проект. Например, при выпуске каталога хочется увидеть все жёстко заданные цвета акций.

```js
import postcss from "postcss";

const warnPrice = {
  postcssPlugin: "warn-price",
  Declaration(decl, { result }) {
    if (decl.prop === "color" && decl.value.startsWith("#")) {
      decl.warn(result, "Проверьте токен цвета", { word: decl.value });
    }
  }
};

const input = ".price { color: #9f1239 }";
const out = await postcss([warnPrice]).process(input, { from: "card.css" });
console.log(out.css);
for (const warning of out.warnings()) console.warn(warning.toString());
```

В ES-модуле с установленным `postcss` пример вернёт исходный CSS и предупреждение с позицией объявления. Замените значение на `var(--price-sale)`, и предупреждение исчезнет. Проверка ловит лишь буквальные шестнадцатеричные значения в `color`.

## Как встроить в обработку

Если исходник написан на SCSS, сначала получите обычный CSS через Sass. Затем плагины могут обработать правила и подготовить результат к выпуску. При диагностике сохраняйте карты исходников, чтобы найти исходную строку. Для постоянных правил контроля стиля подходит [[Stylelint]], за браузерные префиксы отвечает [[Autoprefixer]].

[API PostCSS](https://postcss.org/api/) · [[SCSS]]
