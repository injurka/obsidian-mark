# Autoprefixer

У метки «Новинка» есть правило `user-select: none`. На некоторых целевых движках этому свойству нужен вендорный вариант. Autoprefixer проверяет целевые браузеры по данным поддержки и дополняет CSS при сборке.

```js
import postcss from "postcss";
import autoprefixer from "autoprefixer";

const source = ".badge { user-select: none }";
const plugin = autoprefixer({ overrideBrowserslist: ["Safari 12"] });
const result = await postcss([plugin]).process(source, { from: undefined });
console.log(result.css);
```

Здесь старая версия Safari выбрана специально для демонстрации. В результате перед стандартной декларацией ожидается `-webkit-user-select: none`. В проекте задайте единую политику Browserslist для всех инструментов, убрав локальное переопределение. При смене целевых версий набор префиксов может измениться.

## Чего ожидать от сборки

Плагин не воспроизводит произвольную новую возможность браузера в старом движке. Если визуальный эффект требует отсутствующей функции, задайте базовое оформление и улучшайте его через `@supports`. Для самого каталога отдельно проверьте, что запрет выделения не мешает копированию артикула или цены.

[[Вендорные префиксы]] · [[PostCSS]] · [[Поддержка браузерами и feature queries]] · [Autoprefixer и Browserslist](https://github.com/postcss/autoprefixer)
