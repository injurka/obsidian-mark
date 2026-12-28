# Детекция остановок (Stop Detection) и сегментация поездок

[[GPS & Tracking MOC]]

Две точки на одной парковке с интервалом десять минут ещё не доказывают, что автомобиль всё это время стоял. Приёмник мог не передавать данные. Разделим три состояния — движение, наблюдаемая остановка и отсутствие измерений.

```mermaid
flowchart TD
  T["Упорядоченные измерения"] --> G{"Пауза больше порога?"}
  G -->|Да| B["Закрыть текущий сегмент"]
  G -->|Нет| R["Собрать соседние точки в радиусе"]
  R --> D{"Достаточная длительность?"}
  D -->|Да| S["Сохранить интервал стоянки"]
  D -->|Нет| M["Оставить точки для анализа движения"]
  B --> E["Проверить последний незакрытый интервал"]
```

## Договор о данных

В примере поступают координаты в градусах и время фикса `tMs` в миллисекундах. Соседние точки могут отстоять друг от друга не более чем на 15 с. Стоянкой считаем непрерывный интервал не менее 300 с, в течение которого все точки лежат не дальше 30 м от первой точки кандидата. Пороги выбраны для демонстрации. Для трекера с периодом отправки раз в минуту нужен другой предел разрыва.

Расстояние от первой точки и максимальное расстояние между любыми двумя точками задают разные критерии. Две крайние точки могут отстоять друг от друга на 60 м. Медленное движение внутри круга может выглядеть как остановка, а один выброс разрушит окно. Примените [[Борьба с выбросами (Outlier Detection) по скорости и ускорению|проверку выбросов]] до поиска стоянок.

## Сегментация и среднее у антимеридиана

```js
const wrapLon = n => ((n + 180) % 360 + 360) % 360 - 180;
function distance(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) *
    Math.sin(wrapLon(b.lon - a.lon) * rad / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function segment(points, { maxGapS = 15, minStopS = 300, radiusM = 30 } = {}) {
  if (![maxGapS, minStopS, radiusM].every(n => Number.isFinite(n) && n > 0)) {
    throw new RangeError("Порог должен быть положительным");
  }
  const fixes = [], trips = [], stops = [], gaps = [];
  let group = -1;
  for (const p of points) {
    if (![p.lon, p.lat, p.tMs].every(Number.isFinite) ||
        Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new RangeError("Точка");
    const prev = fixes.at(-1);
    if (prev && p.tMs <= prev.tMs) continue;
    if (!prev || p.tMs - prev.tMs > maxGapS * 1000) {
      if (prev) gaps.push([prev.tMs, p.tMs]);
      group++;
    }
    fixes.push({ ...p, group, stopped: false });
  }
  function trip(start, end) {
    if (end <= start) return;
    let meters = 0;
    for (let k = start + 1; k <= end; k++) meters += distance(fixes[k-1], fixes[k]);
    const seconds = (fixes[end].tMs - fixes[start].tMs) / 1000;
    trips.push({ start, end, meters, seconds, avgKmh: 3.6 * meters / seconds });
  }
  for (let first = 0; first < fixes.length;) {
    let end = first + 1;
    while (end < fixes.length && fixes[end].group === fixes[first].group) end++;
    let moving = first;
    for (let i = first; i < end;) {
      const start = fixes[i];
      let j = i + 1;
      while (j < end && distance(start, fixes[j]) <= radiusM) j++;
      const seconds = (fixes[j - 1].tMs - start.tMs) / 1000;
      if (seconds < minStopS) { i++; continue; }
      trip(moving, i);
      let east = 0, north = 0;
      for (let k = i; k < j; k++) {
        fixes[k].stopped = true;
        east += wrapLon(fixes[k].lon - start.lon);
        north += fixes[k].lat;
      }
      stops.push({ start: i, end: j - 1, seconds,
        lon: wrapLon(start.lon + east / (j - i)), lat: north / (j - i) });
      moving = j - 1;
      i = j;
    }
    trip(moving, end - 1);
    first = end;
  }
  return { fixes, trips, stops, gaps };
}
```

Индексы в результате относятся к `fixes` после исключения повторных и запоздалых пакетов. Точка прибытия заканчивает поездку, точка выезда начинает следующую. Внутренние отрезки стоянки не добавляют пробег. Когда файл заканчивается стоянкой, условие длительности проверяется и без следующего движения.

Среднее 179,99995° и −179,99995° по обычной формуле равно 0°. Здесь долготы сначала переводятся в короткие смещения относительно начала. Центр малого кластера остаётся около 180°. Если интервалы измерений неодинаковы, среднее по точкам сильнее учитывает периоды частой записи.

## Проверка на двух похожих файлах

```js
const parking = Array.from({ length: 31 }, (_, i) => ({
  tMs: i * 10000, lat: 0, lon: i % 2 ? 179.99995 : -179.99995
}));
console.log(segment(parking).stops[0].seconds); // 300
console.log(segment([parking[0], parking[30]]).gaps); // один интервал от 0 до 300000 мс
```

В первом случае есть наблюдаемая стоянка без поездок. Во втором случае две изолированные точки, нет ни стоянки, ни измеренного пути между ними. Для передачи в [[Фильтр Калмана (Kalman Filter, EKF) для сглаживания координат|фильтр Калмана]] добавьте к входным точкам `sigmaM` и передайте полученные `fixes` с тем же порогом разрыва.

Этот пакетный алгоритм может повторно просматривать длинное окно и в худшем случае требует квадратичного времени. В потоке сначала показывайте «возможная остановка», подтверждайте событие после накопления данных и ограничивайте размер окна. Для поиска повторных посещений одного места полезна пространственная кластеризация. Разные визиты при этом всё равно нужно отделять по времени.

[[Воспроизведение трека (Playback Controller со слайдером и перемоткой)|Воспроизведение трека]] · [Расстояния на сфере](https://www.movable-type.co.uk/scripts/latlong.html)
