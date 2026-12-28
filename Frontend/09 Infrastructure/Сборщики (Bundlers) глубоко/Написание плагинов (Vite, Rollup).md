# Написание плагинов Vite и Rollup · метка версии в журнале ошибки

При жалобе на пропавший модуль читалки важно узнать, **какую сборку уже исполняет вкладка**. Запрос текущего `release.json` после публикации B покажет B, хотя приложение A запущено несколько часов назад. Встроим метку в JavaScript при сборке, а рядом с файлами сохраним краткий отчёт для CI.

## Где плагин получает данные

```mermaid
flowchart LR
  I["Импорт virtual:release"] --> R["resolveId · внутреннее имя"]
  R --> L["load · исходный код модуля"]
  L --> T["transform · обработка модулей"]
  T --> G["Граф и формирование чанков"]
  G --> B["generateBundle · отчёт"]
```

В разработке Vite обрабатывает запросы отдельных модулей. Полный набор файлов выпуска появляется при сборке. Поэтому результат `generateBundle` проверяем через `vite build`. В Vite 8 сборкой управляет Rolldown, поддерживающий множество соглашений плагинов Rollup. Для переносимости проверяйте конкретные используемые хуки.

## Плагин мини-проекта

Файл `release.mjs` находится рядом с `main.js` из [[Tree Shaking и Chunking под капотом|примера динамического импорта]].

```js
export function releasePlugin(release) {
  const name = "virtual:release";
  const resolved = "\0" + name;
  return {
    name: "reader-release",
    resolveId(id) {
      return id === name ? resolved : null;
    },
    load(id) {
      return id === resolved
        ? "export const release = " + JSON.stringify(release) + ";"
        : null;
    },
    generateBundle(_, bundle) {
      const lazy = Object.values(bundle)
        .filter(file => file.type === "chunk" && file.isDynamicEntry)
        .map(file => file.fileName).sort();
      this.emitFile({
        type: "asset",
        fileName: "release.json",
        source: JSON.stringify({ release, lazy })
      });
    }
  };
}
```

`resolveId` узнаёт публичное имя. Нулевой символ у внутреннего идентификатора обозначает виртуальный модуль. `load` возвращает валидный исходник JavaScript. `JSON.stringify` экранирует значение для строкового литерала. Встраиваемая метка публична, используйте идентификатор выпуска без секретов.

В `generateBundle` среди результатов могут находиться и файлы ресурсов, и чанки. Поле `isDynamicEntry` относится к чанкам. Метод `this.emitFile` добавляет в выпуск отдельный отчёт. Массив `lazy` содержит динамические точки входа. Полный набор CSS, импортов и ресурсов отслеживает основной манифест Vite.

Подключите плагин через `vite.config.mjs`.

```js
import { releasePlugin } from "./release.mjs";

export default {
  plugins: [releasePlugin(process.env.RELEASE || "local")],
  build: { manifest: true }
};
```

## Что проверять при изменении плагина

В результате сборки A тестовый `dist-A/release.json` содержит такую запись.

```json
{"release":"A","lazy":["assets/reader-Csbou8ta.js"]}
```

Сравните `lazy` с `reader.js` в манифесте и надписью «Каталог A» в браузере. Если метка равна `local` в CI, проверьте переменную `RELEASE` на этапе сборки. Передача её при запуске готового Nginx уже не изменит встроенную строку.

Если требуется преобразовывать исходный код, ограничьте `transform` целевыми файлами и верните корректную карту исходников. Глобальная замена текста способна повредить комментарий или строковый литерал. Для изменения стартового HTML у Vite есть `transformIndexHtml`, для обработки запросов в разработке — `configureServer`.

[[Infrastructure]] · [[Внутреннее устройство (Webpack, Vite, Rollup)]] · [[Source Maps]] · [Plugin API Vite](https://vite.dev/guide/api-plugin) · [Хуки Rollup](https://rollupjs.org/plugin-development/)
