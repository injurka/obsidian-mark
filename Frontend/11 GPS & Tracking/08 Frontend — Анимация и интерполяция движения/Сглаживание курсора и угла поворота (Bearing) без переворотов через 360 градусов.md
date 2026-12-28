# Сглаживание курсора и угла поворота (Bearing) без переворотов через 360 градусов

[[GPS & Tracking MOC]]

Последний курс автомобиля 355°, новый 5°. Обычное вычитание даёт −350°, хотя физически достаточно повернуть на 10° по часовой стрелке. Чтобы на середине поворота значок смотрел на север, вычислим знаковую разность по короткой дуге.

```mermaid
flowchart LR
  A["355°"] -->|Короткая дуга| B["0° · север"]
  B --> C["5°"]
  A -.->|Прямое вычитание| D["180° · юг"]
  D -.-> C
```

## Разность и интерполяция

Сохраните следующие три блока как `BearingSmoothing.ts`.

```typescript
const norm = (angle: number) => ((angle % 360) + 360) % 360;

export function getShortestAngleDelta(from: number, to: number) {
  return norm(to - from + 180) - 180;
}

export function lerpAngle(from: number, to: number, t: number) {
  const u = Math.min(1, Math.max(0, t));
  return norm(from + getShortestAngleDelta(from, to) * u);
}
```

Оператор `%` в JavaScript возвращает остаток со знаком делимого. Двойное приведение работает и для отрицательных углов. У диапазона `[-180, 180)` на границе выбран поворот −180°. При наличии данных о направлении вращения можно разрешать эту неоднозначность по предыдущему шагу.

## Начальный курс по двум координатам

Измерение положения само по себе не даёт ориентации корпуса машины. Из двух точек на сфере можно получить начальное направление движения по кратчайшей дуге. При совпадении точек или противоположных точках сферы однозначного направления нет.

```typescript
export function calculateBearing(lng1: number, lat1: number,
                                 lng2: number, lat2: number): number | null {
  const rad = Math.PI / 180;
  const a = lat1 * rad, b = lat2 * rad;
  const d = getShortestAngleDelta(lng1, lng2) * rad;
  const y = Math.sin(d) * Math.cos(b);
  const x = Math.cos(a)*Math.sin(b) - Math.sin(a)*Math.cos(b)*Math.cos(d);
  return Math.hypot(x, y) < 1e-12 ? null : norm(Math.atan2(y, x) / rad);
}
```

Переход от 179° к −179° по экватору даёт 90°. Если смещение сравнимо с погрешностью измерения, численно определённый курс всё равно может оказаться шумом. Для остановки нужно отдельное решение.

## Сглаживание с учётом времени

При неизменном коэффициенте на кадр экран с частотой 120 Гц успевает сделать вдвое больше шагов, чем экран 60 Гц. Для одинакового затухания за секунду пусть вес зависит от длительности шага. Постоянная времени `tauS` задаёт время, за которое остаток угловой ошибки уменьшится до доли $e^{-1}$.

```typescript
export class RobustBearingSmoother {
  constructor(private angle: number, private minKmh = 3, private tauS = .25) {
    if (!(tauS > 0) || !Number.isFinite(angle)) throw new RangeError("Параметры курса");
    this.angle = norm(angle);
  }
  update(target: number | null, speedKmh: number, dtS: number) {
    if (target === null || ![target, speedKmh, dtS].every(Number.isFinite) ||
        speedKmh < this.minKmh || dtS <= 0) return this.angle;
    const alpha = 1 - Math.exp(-dtS / this.tauS);
    this.angle = lerpAngle(this.angle, target, alpha);
    return this.angle;
  }
  getBearing() { return this.angle; }
}
```

На стоянке передайте нулевую скорость. После разрыва начните новый экземпляр с первым надёжным курсом. При зашумлённой скорости используйте разные пороги входа и выхода из остановки, чтобы курс не дрожал вокруг одной границы.

## Отображение в MapLibre

```typescript
marker.setRotation(smoothedBearing);
map.setLayoutProperty("vehicle-layer", "icon-rotate", ["get", "bearing"]);
```

Первая строка предназначена для отдельного DOM-маркера. Прямая запись в его `style.transform` может затереть позиционирование, которое выполняет карта. Вторая строка задаёт поворот по свойству каждой географической сущности слоя. Для значка, направленного вверх при нулевом угле, проверьте север и восток при повёрнутой карте.

[[Режимы слежения камеры (Follow mode, Heading-up vs North-up, Smooth lerping)|Слежение камеры]] · [[Детекция остановок (Stop Detection) и сегментация поездок|Стоянки]] · [MapLibre Marker](https://maplibre.org/maplibre-gl-js/docs/API/classes/Marker/)
