# Борьба с выбросами (Outlier Detection) по скорости и ускорению

> [!info] Навигация
> Родительский раздел: [[GPS & Tracking MOC]]

## Природа выбросов в спутниковом трекинге

Сырой поток геокоординат от любого GPS-трекера или смартфона изобилует аномалиями (Outliers, «выколотые точки», телепортации). Типичные сценарии:
1. **Городской каньон:** Автомобиль стоит на светофоре возле высотного здания со стеклянным фасадом. Отраженный сигнал создает иллюзию мгновенного скачка на 150 метров в сторону за секунду, что соответствует 540 км/ч, а через 1 секунду точка возвращается обратно.
2. **Выезд из тоннеля / паркинга:** Приемник теряет сигнал на 5 минут, а при первом «холодном» захвате спутников выдает предварительную точку с погрешностью в десятки километров, прежде чем сойдется эфемеридный фильтр.
3. **Спуфинг и глушилки:** В зонах действия средств РЭБ координаты начинают хаотично метаться со сверхзвуковыми скоростями.

Если скармливать такой «грязный» трек в алгоритмы расчета пробега или отображения на карте, одометр накрутит лишние десятки километров, а полилиния превратится в «ежа» с длинными острыми шипами.

```mermaid
flowchart LR
    A["Сырая точка P(k)<br/>(lat, lon, time)"] --> B{"Проверка 1:<br/>Фильтр точности<br/>(accuracy <= maxAcc)"}
    B -- Нет --> REJ1["Отклонить (Шум точности)"]
    B -- Да --> C{"Проверка 2:<br/>Скоростной фильтр<br/>(v <= v_max)"}
    C -- Нет --> REJ2["Отклонить (Телепортация)"]
    C -- Да --> D{"Проверка 3:<br/>Ускорение<br/>(|a| <= a_max)"}
    D -- Нет --> REJ3["Отклонить (Физически невозможно)"]
    D -- Да --> ACCEPT["Принять точку в трек"]
```

---

## Физико-математические критерии валидации

Для каждого движущегося объекта существуют фундаментальные кинематические ограничения реального мира.

### 1. Фильтр точности (Accuracy Gating)
[W3C Geolocation](https://www.w3.org/TR/geolocation/) задаёт для `accuracy` горизонтальную точность в метрах при уровне доверия 68%. У других источников возможны другие определения. В фильтре ниже значение служит порогом качества, преобразование в СКО одной оси разбирает [[Фильтр Калмана (Kalman Filter, EKF) для сглаживания координат|фильтр Калмана]].
$$\text{Если } \text{accuracy}_k > \text{THRESHOLD}_{\text{acc}} \implies \text{DROP}$$
Типичные пороги: $\le 30$ м для автотранспорта, $\le 15$ м для бега и пешеходов.

### 2. Кинематический фильтр скорости (Velocity Threshold)
Расстояние между последовательными точками $P_{k-1}$ и $P_k$ вычисляется по формуле **Хаверсина (Haversine)** или геодезической дуге Винсенти.
Средняя скорость по кратчайшему расстоянию между двумя измерениями в м/с при расстоянии в метрах и времени в секундах
$$v_k = \frac{\text{Distance}(P_{k-1}, P_k)}{\Delta t_k}, \quad \text{где } \Delta t_k = t_k - t_{k-1}$$

| Режим перемещения | Пример порога для профиля $v_{\max}$ |
| :--- | :--- |
| Пешеход / Турист | $15 \text{ км/ч} \approx 4.16 \text{ м/с}$ |
| Велосипед / Самокат | $50 \text{ км/ч} \approx 13.88 \text{ м/с}$ |
| Городской автомобиль | $160 \text{ км/ч} \approx 44.44 \text{ м/с}$ |
| Скоростной поезд / Самолет | $350 \text{ км/ч} / 1000 \text{ км/ч}$ |

Если $v_k > v_{\max}$, точка $P_k$ отклоняется по политике примера. Превышение порога может означать неверный профиль движения или ошибку времени.

### 3. Фильтр ускорения (Acceleration Validation)
Скорости относятся к серединам двух соседних интервалов. При разной частоте измерений учитываем расстояние во времени между этими серединами.
$$a_k = \frac{|v_k-v_{k-1}|}{(\Delta t_k + \Delta t_{k-1})/2}$$
Это оценка изменения модуля скорости. На равномерном повороте она может быть нулевой даже при ненулевом векторном ускорении. Для примера примем порог 7 м/с². В реальном треке сравните ложные срабатывания при торможении, развороте и старте с места.

### 4. Треугольный фильтр разворота (Angle / Spike Detection)
Выброс часто выглядит как одиночный скачок в сторону и возврат назад. В этом случае угол между векторами $\vec{P_{k-1}P_k}$ и $\vec{P_k P_{k+1}}$ близок к $180^\circ$ (острый угол возврата):
$$\cos(\theta) = \frac{\vec{u} \cdot \vec{v}}{|\vec{u}| \cdot |\vec{v}|} \approx -1$$
Если точка отклоняется на большое расстояние, а следующая точка возвращается близко к исходной траектории — средняя точка отбрасывается как ложный спайк.

---

## Потоковая проверка на TypeScript

Ниже представлена потоковая реализация очистки гео-трека в режиме реального времени:

```typescript
export interface TrackPoint {
  lat: number;
  lon: number;
  timestampMs: number;
  accuracy?: number;
}

export interface OutlierFilterConfig {
  maxAccuracyMeters: number;
  maxSpeedMps: number;
  maxAccelerationMps2: number;
  minDeltaTimeMs: number;
  maxGapMs: number;
}

export class KinematicOutlierDetector {
  private lastAcceptedPoint: TrackPoint | null = null;
  private previousVelocityMps: number | null = null;
  private previousDtS = 0;
  private config: OutlierFilterConfig;

  private readonly EARTH_RADIUS_METERS = 6371000;

  constructor(config?: Partial<OutlierFilterConfig>) {
    this.config = {
      maxAccuracyMeters: 35,       // Максимально допустимая погрешность
      maxSpeedMps: 45,             // 45 м/с = 162 км/ч (для авто)
      maxAccelerationMps2: 7.0,    // Допустимое ускорение (м/с²)
      maxGapMs: 15000,
      minDeltaTimeMs: 200,         // Игнорируем дублирующие точки с разницей < 200мс
      ...config,
    };
  }

  /**
   * Вычисление расстояния по формуле Хаверсина
   */
  public getDistanceMeters(p1: TrackPoint, p2: TrackPoint): number {
    const toRad = Math.PI / 180;
    const dLat = (p2.lat - p1.lat) * toRad;
    const dLon = (p2.lon - p1.lon) * toRad;

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(p1.lat * toRad) * Math.cos(p2.lat * toRad) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return this.EARTH_RADIUS_METERS * c;
  }

  /**
   * Проверка входящей точки на валидность.
   * Возвращает true, если точка физически достоверна.
   */
  public validatePoint(point: TrackPoint): { isValid: boolean; reason?: string; newSegment?: boolean } {
    if (![point.lat, point.lon, point.timestampMs].every(Number.isFinite) ||
        Math.abs(point.lat) > 90 || Math.abs(point.lon) > 180 ||
        (point.accuracy !== undefined && (!Number.isFinite(point.accuracy) || point.accuracy < 0))) {
      return { isValid: false, reason: 'Invalid fix' };
    }
    // 1. Проверка точности (accuracy)
    if (point.accuracy !== undefined && point.accuracy > this.config.maxAccuracyMeters) {
      return { isValid: false, reason: `Excessive accuracy error: ±${point.accuracy}m` };
    }

    if (!this.lastAcceptedPoint ||
        point.timestampMs - this.lastAcceptedPoint.timestampMs > this.config.maxGapMs) {
      this.reset();
      this.lastAcceptedPoint = point;
      return { isValid: true, newSegment: true };
    }

    const dtSeconds = (point.timestampMs - this.lastAcceptedPoint.timestampMs) / 1000;

    // 2. Защита от дублей и отрицательного времени
    if (dtSeconds < (this.config.minDeltaTimeMs / 1000)) {
      return { isValid: false, reason: 'Time interval too short or negative' };
    }

    const distance = this.getDistanceMeters(this.lastAcceptedPoint, point);
    const speed = distance / dtSeconds;

    // 3. Проверка на максимальную скорость
    if (speed > this.config.maxSpeedMps) {
      return { isValid: false, reason: `Speed violation: ${(speed * 3.6).toFixed(1)} km/h` };
    }

    // 4. Проверка на максимальное ускорение
    const acceleration = this.previousVelocityMps === null ? 0 :
      Math.abs(speed - this.previousVelocityMps) / ((dtSeconds + this.previousDtS) / 2);
    if (acceleration > this.config.maxAccelerationMps2) {
      return { isValid: false, reason: `Acceleration violation: ${acceleration.toFixed(2)} m/s²` };
    }

    // Точка прошла все фильтры
    this.lastAcceptedPoint = point;
    this.previousVelocityMps = speed;
    this.previousDtS = dtSeconds;
    return { isValid: true };
  }

  public reset(): void {
    this.lastAcceptedPoint = null;
    this.previousVelocityMps = null;
    this.previousDtS = 0;
  }
}
```

---

## Архитектурные нюансы: «Ловушка первого ошибочного фикса»

Что произойдет, если первая точка поездки оказалась выбросом (например, из-за кэша сотовой вышки в другом районе города)? Если зафиксировать ее как `lastAcceptedPoint`, все последующие **правильные** точки будут отклоняться фильтром скорости как телепортация!

В примере после превышения `maxGapMs` с момента последнего принятого измерения открывается новый сегмент. Даже если причиной паузы стали отклонённые пакеты, сквозной отрезок не строится. Для более быстрого восстановления можно проверять согласованность нескольких новых точек друг с другом. Безусловный приём после фиксированного числа отказов способен принять очередной выброс.

Проверьте последовательность из двух одинаковых координат с интервалом 1 с, затем перемещение на 20 м за следующую секунду. Предыдущая скорость равна нулю и уже известна. Ускорение 20 м/с² превышает порог, несмотря на допустимую скорость. Точка через 16 с после последней принятой открывает новый сегмент без вычисления скорости через разрыв.

[[Детекция остановок (Stop Detection) и сегментация поездок]] · [[Поворот, стоянка и разрыв GPS-трека]]
