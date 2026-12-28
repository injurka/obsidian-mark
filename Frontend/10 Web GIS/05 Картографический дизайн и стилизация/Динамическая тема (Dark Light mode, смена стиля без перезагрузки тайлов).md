# Светлая и тёмная тема карты

После переключения темы у вокзала должны остаться подпись, выделение и актуальные данные маршрута. Если меняется только палитра, можно обновить свойства существующих слоёв. Если другая тема использует новую структуру слоёв или дополнительные шрифты, понадобится замена документа стиля.

```mermaid
flowchart TD
    A["Пользователь изменил тему"] --> B{"Только цвет и прозрачность?"}
    B -->|Да| C["Обновить paint существующих слоёв"]
    B -->|Нет| D["Передать новый стиль в setStyle"]
    D --> E["Сверить источники, спрайты, глифы и слои"]
    E --> F["Проверить и восстановить пользовательские данные"]
    C --> G["Проверить читаемость карты"]
    F --> G
```

## 1. Изменить палитру

Пример рассчитан на загруженный стиль с фоном `background`, водоёмами `water` типа `fill`, дорогами `roads` типа `line` и подписями `place-labels` типа `symbol`. Сверь ID с `map.getStyle().layers`. Для слоёв MVT это идентификатор правила отрисовки, а не имя `source-layer` внутри тайла.

```ts
import type { Map as MapLibreMap } from 'maplibre-gl'

const palettes = {
  light: {
    background: '#f4f3f0', water: '#a0c8f0', roads: '#ffffff',
    text: '#243548', halo: '#ffffff'
  },
  dark: {
    background: '#191a1a', water: '#0e2540', roads: '#424d56',
    text: '#f1f4f9', halo: '#191a1a'
  }
}

function applyMapTheme(map: MapLibreMap, theme: keyof typeof palettes) {
  const colors = palettes[theme]
  map.setPaintProperty('background', 'background-color', colors.background)
  map.setPaintProperty('water', 'fill-color', colors.water)
  map.setPaintProperty('roads', 'line-color', colors.roads)
  map.setPaintProperty('place-labels', 'text-color', colors.text)
  map.setPaintProperty('place-labels', 'text-halo-color', colors.halo)
}

export function followSystemTheme(map: MapLibreMap) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () => applyMapTheme(map, media.matches ? 'dark' : 'light')
  apply()
  media.addEventListener('change', apply)
  return () => media.removeEventListener('change', apply)
}
```

Вызови `followSystemTheme(map)` после загрузки нужного стиля. Сохрани возвращённую функцию и вызови её перед удалением карты или при переходе к ручному выбору темы. При замене всего стиля текущую палитру нужно применить к новым слоям после их появления.

Смена цвета существующего векторного слоя обычно позволяет повторно использовать геометрию. У растровой подложки текст и цвета уже входят в изображение. Для полноценной замены палитры могут потребоваться другие тайлы.

## 2. Заменить документ стиля

```ts
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl'

function switchStyle(map: MapLibreMap, next: StyleSpecification) {
  map.setStyle(next, { diff: true })
}
```

При `diff: true` MapLibre пытается вычислить различия и применить необходимые изменения. Изменение ресурсов `sprite` или `glyphs` может потребовать полной перестройки стиля. Опция `diff: false` запрашивает полное обновление явно. Наличие сетевой загрузки зависит также от адресов ресурсов и политик кэширования.

Слой маршрута, добавленный в предыдущий стиль через `addLayer`, может исчезнуть, если следующий документ его не содержит. Храни маршрут и идентификатор выбранного пункта в модели приложения. Включай их в итоговый документ или восстанавливай после загрузки, проверяя наличие источников и слоёв, чтобы не создавать дубликаты.

## Проверить переход

Сравни две темы при неизменной камере. В [[Network Tab]] отдели запросы нового стиля, глифов, спрайтов и тайлов. В [[Chrome DevTools Performance]] посмотри на время кадра в момент смены темы. После нескольких переключений убедись, что обработчики не дублируются и подпись видна на дороге, воде и фоне зданий. Для [[Оффлайн-карты (Service Worker, Cache API, IndexedDB)|офлайн-карты]] повтори проверку без сети.

[MapLibre Map.setStyle](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/#setstyle) · [StyleSwapOptions](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/StyleSwapOptions/) · [[Палитры, типографика, Text Halo и адаптивные фильтры по зумам]] · [[Web GIS MOC]]
