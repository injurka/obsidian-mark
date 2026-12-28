# Градиентная окраска трека по скорости и высоте (MapLibre Expressions)

> [!info] Навигация
> Родительский раздел: [[GPS & Tracking MOC]]

## Зачем нужна аналитическая окраска трека

Монотонная синяя или черная линия трека на карте информативна лишь с точки зрения геометрии перемещения. Однако для глубокого анализа телеметрии (в фитнес-сервисах вроде Strava, в расследованиях инцидентов ДТП, при контроле расхода топлива или анализе высотного профиля дрона) критически важно видеть динамические параметры прямо на линии маршрута:
- **Окраска по скорости (Speed Heatmap):** Зеленый цвет — свободная трасса ($80-110\text{ км/ч}$), желтый — городской поток ($40-60\text{ км/ч}$), красный — глухая пробка или стоянка ($0-10\text{ км/ч}$).
- **Окраска по высоте (Elevation Profile):** Цветовая шкала высоты над уровнем моря от равнины до горных перевалов.
- **Окраска по градиенту уклона (Slope / Grade):** Красный при крутом подъеме в гору $>12\%$, синий на спусках.

В современных движках векторных карт (MapLibre GL JS / Mapbox GL JS) эта задача решается аппаратно на GPU через свойство `line-gradient` и встроенный язык **MapLibre Expressions**.

```mermaid
flowchart LR
    subgraph TrackPoints ["GPS Точки трека"]
        P1["P1 (V = 0 км/ч)"]
        P2["P2 (V = 45 км/ч)"]
        P3["P3 (V = 100 км/ч)"]
    end

    subgraph GPUShader ["Фрагментный шейдер MapLibre"]
        LineProgress["line-progress (Метрика от 0.0 до 1.0 вдоль геометрии)"]
        InterpolateExpr["['interpolate', ['linear'], ['line-progress'], ...]"]
    end

    subgraph ScreenTrack ["Градиентная линия на экране"]
        RenderedLine["Красный -> Желтый -> Зеленый"]
    end

    TrackPoints --> LineProgress --> InterpolateExpr --> RenderedLine
```

---

## Механизм `line-gradient` и `line-progress`

Для работы аппаратного градиента в MapLibre необходимо соблюдение двух условий:
1. В источнике данных `GeoJSONSource` обязательно должен быть включен флаг:
   `lineMetrics: true`
   Этот флаг заставляет движок рассчитать для каждой вершины нормализованную дистанцию вдоль полилинии от $0.0$ (начало трека) до $1.0$ (конец трека).
2. В стиле слоя `line` используется выражение с ключевым словом `line-progress`:

```typescript
map.addSource('speed-track-source', {
  type: 'geojson',
  lineMetrics: true, // КРИТИЧЕСКИ ВАЖНО ДЛЯ РАБОТЫ line-gradient
  data: myTrackGeoJson
});

map.addLayer({
  id: 'speed-track-layer',
  type: 'line',
  source: 'speed-track-source',
  layout: {
    'line-join': 'round',
    'line-cap': 'round'
  },
  paint: {
    'line-width': 5,
    'line-gradient': [
      'interpolate',
      ['linear'],
      ['line-progress'],
      0.0, '#ef4444', // Красный (начало)
      0.5, '#eab308', // Желтый (середина)
      1.0, '#22c55e'  // Зеленый (финиш)
    ]
  }
});
```

---

## Генератор динамического градиента по реальной скорости

Поскольку свойство `line-progress` оперирует абстрактной шкалой от $0.0$ до $1.0$, чтобы окрасить линию в соответствии с физической скоростью каждого отрезка, фронтенд должен выполнить предрасчет:
1. Вычислить накопленную длину в координатах Web Mercator для непрерывного участка. Шкала `line-progress` привязана к длине линии в проекции. На больших перепадах широты доли длины на местности могут отличаться.
2. Нормализовать расстояния точек в интервал $[0, 1]$.
3. Сопоставить каждой точке ее цвет в зависимости от скорости.
4. Динамически сгенерировать MapLibre Expression.

### TypeScript: Утилита построения градиента по скорости

```typescript

export interface TrackPointTelemetry {
  coords: [number, number]; // [lng, lat]
  speedKmh: number;
}

// Цветовая палитра скоростных зон
export function getColorForSpeed(speedKmh: number): string {
  if (speedKmh <= 10) return '#ef4444'; // Красный (пробка / остановка)
  if (speedKmh <= 40) return '#f97316'; // Оранжевый (медленное движение)
  if (speedKmh <= 60) return '#eab308'; // Желтый (городской режим)
  if (speedKmh <= 90) return '#84cc16'; // Салатовый (загородная трасса)
  return '#22c55e';                    // Зеленый (магистраль >90 км/ч)
}

/**
 * Создает скомпилированное выражение 'line-gradient' для MapLibre
 */
export function buildSpeedGradientExpression(points: TrackPointTelemetry[]): any[] {
  if (points.length < 2) {
    return ['interpolate', ['linear'], ['line-progress'], 0, '#2563eb', 1, '#2563eb'];
  }

  // 1. Расчет кумулятивных расстояний для всех точек
  const totalPoints = points.length;
  const distances: number[] = [0];
  let cumulativeDistance = 0;

  for (let i = 1; i < totalPoints; i++) {
    const [lon1, lat1] = points[i - 1].coords;
    const [lon2, lat2] = points[i].coords;
    if (Math.abs(lon2 - lon1) > 180 || Math.max(Math.abs(lat1), Math.abs(lat2)) > 85.051129) {
      throw new RangeError("Разделите линию на границе проекции");
    }
    const rad = Math.PI / 180;
    const y = (lat: number) => Math.asinh(Math.tan(lat * rad));
    const segDist = Math.hypot((lon2 - lon1) * rad, y(lat2) - y(lat1));
    cumulativeDistance += segDist;
    distances.push(cumulativeDistance);
  }

  if (cumulativeDistance === 0) {
    return ['interpolate', ['linear'], ['line-progress'], 0, '#2563eb', 1, '#2563eb'];
  }

  // 2. Формирование пар [progress, color]
  const expression: any[] = ['interpolate', ['linear'], ['line-progress']];

  const step = Math.max(1, Math.ceil(totalPoints / 100));
  let prev = -1;
  for (let i = 0; i < totalPoints - 1; i += step) {
    const progress = distances[i] / cumulativeDistance;
    if (progress <= prev || progress >= 1) continue;
    expression.push(progress, getColorForSpeed(points[i].speedKmh));
    prev = progress;
  }
  expression.push(1, getColorForSpeed(points[totalPoints - 1].speedKmh));
  return expression;
}
```

---

## Что проверить на остановке

Для трёх координат с одинаковыми первыми двумя точками в выражении должны остаться две разные отметки `0` и `1`. Повторный `1` или одинаковые промежуточные значения нарушают требование строго возрастающих аргументов `interpolate`. Время стоянки нельзя выразить длиной нулевого отрезка. Покажите его отдельной меткой. Разрыв связи и пересечение антимеридиана обрабатывайте до построения каждой линии.

[[Детекция остановок (Stop Detection) и сегментация поездок]] · [MapLibre о line-progress и interpolate](https://maplibre.org/maplibre-style-spec/expressions/)

## Альтернатива: Разбиение на отдельные сегменты (Segment-based styling)

Если вам требуется резкая смена цвета без плавных градиентных переходов между точками (например, дискретные статусы: «движение», «парковка», «эвакуация»), применяется разбиение полилинии на коллекцию отдельных `Feature<LineString>`:

```typescript
export function buildSegmentedFeatureCollection(points: TrackPointTelemetry[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const avgSpeed = (p1.speedKmh + p2.speedKmh) / 2;

    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [p1.coords, p2.coords]
      },
      properties: {
        speed: avgSpeed,
        color: getColorForSpeed(avgSpeed)
      }
    });
  }

  return {
    type: 'FeatureCollection',
    features
  };
}
```

В слое MapLibre цвет задается элементарным выражением от свойства фичи:
```typescript
const paint = {
  'line-color': ['get', 'color'],
  'line-width': 4
}
```

---

## Сравнение подходов

| Параметр | GPU `line-gradient` (`lineMetrics`) | Сегментированный GeoJSON (`LineString` на сегмент) |
| :--- | :--- | :--- |
| **Количество фичей в памяти** | 1 фича на весь трек | $N - 1$ фичей (по фиче на каждый отрезок) |
| **Сглаживание переходов** | Плавное аппаратное интерполирование цветов на GPU | Резкие дискретные стыки между сегментами |
| **Интерактивность (Hover / Click)** | Клик возвращает весь трек целиком | Клик возвращает конкретный секундный сегмент |
| **Поддержка динамического стриминга** | Требует пересчета длин стопов при росте | Легко дописывать новый сегмент в конец |

> [!important] Ограничение шейдеров WebGL
> Не создавайте в выражении `interpolate` более $150-200$ контрольных точек (`stops`). Это может превысить лимит инструкций фрагментного шейдера на слабых видеокартах мобильных телефонов и привести к сбою рендеринга слоя. Всегда применяйте сэмплирование (downsampling).
