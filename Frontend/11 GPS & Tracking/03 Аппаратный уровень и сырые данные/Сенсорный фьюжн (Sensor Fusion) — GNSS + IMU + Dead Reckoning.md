# Сенсорный фьюжн (Sensor Fusion) — GNSS + IMU + Dead Reckoning

> [!info] Навигация
> Родительский раздел: [[GPS & Tracking MOC]]

## Что это такое и почему одного GNSS недостаточно

В идеальных условиях (открытое поле, ясное небо) многочастотный GNSS-приемник дает точность в единицы метров или сантиметров. Но реальный мир трекинга состоит из «городских каньонов» (Urban Canyons) с небоскребами, многоуровневых тоннелей, подземных паркингов и мостов.

В этих сценариях чистый GNSS деградирует:
1. **Эффект многолучевости (Multipath):** Радиосигнал отражается от стеклянных фасадов и асфальта, приходя к антенне с опозданием. Метка мгновенно «улетает» на параллельную улицу или начинает хаотично метаться с разбросом 30–70 метров.
2. **Полное затенение (GNSS Outage):** В автомобильных тоннелях Лефортово или под Ла-Маншем спутниковый сигнал пропадает на 100%. Обычный навигатор замирает на въезде и «просыпается» лишь через несколько минут после выезда, пропустив нужный съезд.
3. **Низкая частота обновления:** Спутники обновляют фикс с частотой 1–5 Гц (в редких чипах до 10 Гц). Для динамики автомобиля на скорости 120 км/ч (33.3 м/с) задержка в 1 секунду означает «слепую зону» длиной 33 метра.

**Сенсорный фьюжн (Sensor Fusion)** решает эту проблему путем математического объединения взаимодополняющих физических датчиков: абсолютного, но медленного и подверженного шумам GNSS, и относительных, но сверхбыстрых (100–200 Гц) инерциальных датчиков (IMU).

```mermaid
flowchart TD
    subgraph Sensors["Сенсорный комплекс"]
        GNSS["GNSS Приемник (1-5 Hz)<br/>- Абсолютные координаты<br/>- Дрифт отсутствует<br/>- Подвержен шумам и городским каньонам"]
        IMU["IMU: Акселерометр + Гироскоп (100-200 Hz)<br/>- Высокая частота обновления<br/>- Устойчив к внешним помехам<br/>- Накапливает дрейф со временем"]
        ODO["Одометрия колес / CAN-bus<br/>- Линейная скорость колеса<br/>- Датчик угла поворота руля"]
    end

    subgraph FusionEngine["Extended Kalman Filter (EKF) Core"]
        Predict["Фаза предсказания (Prediction):<br/>Интегрирование IMU и расчет Dead Reckoning<br/>Частота: 100-200 Гц"]
        Update["Фаза коррекции (Measurement Update):<br/>Корректировка вектора состояния по GNSS<br/>Калибровка смещения (Bias) гироскопа<br/>Частота: 1-5 Гц"]
        Predict --> Update
        Update --> Predict
    end

    GNSS -->|"Медленные измерения (Pos, Vel)"| Update
    IMU -->|"Угловые скорости (rad/s), ускорение (m/s²)"| Predict
    ODO -->|"Wheel speed pulses"| Predict

    FusionEngine --> Out["Непрерывная высокоточная телеметрия (50-100 Hz)<br/>Position, Velocity, Attitude (Roll, Pitch, Yaw)"]
```

---

## Архитектура IMU (Inertial Measurement Unit)

Инерциальный измерительный модуль в смартфонах и трекерах представляет собой 6-DOF или 9-DOF MEMS-чип (например, Bosch BMI160/BMI270, TDK InvenSense ICM-42688):

- **3-осевой акселерометр (Accelerometer):** измеряет удельную силу / кажущееся ускорение ($m/s^2$) вдоль осей $X, Y, Z$, включая вектор гравитации Земли ($g \approx 9.81 \, m/s^2$).
- **3-осевой гироскоп (Gyroscope):** измеряет угловую скорость вращения ($\text{rad/s}$ или $\text{deg/s}$) вокруг осей $X, Y, Z$ (крен, тангаж, рыскание: Roll, Pitch, Yaw).
- **3-осевой магнитометр (Magnetometer / Компас):** измеряет вектор магнитного поля Земли (в микротеслах $\mu T$), позволяя привязать рыскание (Heading) к магнитному полюсу.

---

## Принцип счисления пути: Dead Reckoning (DR)

**Dead Reckoning (DR)** — метод расчета текущего положения на основе предыдущего известного положения, скорости и направления движения:

$$x_k = x_{k-1} + v_k \cdot \Delta t \cdot \cos(\theta_k)$$
$$y_k = y_{k-1} + v_k \cdot \Delta t \cdot \sin(\theta_k)$$

Где:
- $(x_{k-1}, y_{k-1})$ — предыдущая координата;
- $v_k$ — линейная скорость (полученная от интеграла акселерометра или CAN-шины колес);
- $\theta_k$ — курс движения (интеграл угловой скорости гироскопа);
- $\Delta t$ — шаг времени между итерациями датчика (например, $0.01$ с при 100 Гц).

### Проблема квадратичного дрейфа (Drift Accumulation)
MEMS-датчики неизбежно страдают от смещения нуля (**Sensor Bias**). Даже ничтожное постоянное смещение гироскопа в $0.1^\circ/\text{с}$ за 60 секунд нахождения в тоннеле приведет к ошибке курса в $6^\circ$. А двукратное интегрирование малейшей ошибки акселерометра вызывает квадратичный рост ошибки положения ($s = \frac{a \cdot t^2}{2}$): за 1 минуту отклонение может составить несколько километров!

Именно поэтому чистый Dead Reckoning без коррекции спутниками быстро теряет смысл.

---

## Сравнение типов интеграции: Loosely vs Tightly Coupled

В телематических чипсетах (например, u-blox NEO-M8U / ZED-F9R с технологией **ADR / UDR** — Automotive/Untethered Dead Reckoning) применяются разные уровни связывания:

| Характеристика | Loosely Coupled (Слабосвязанный) | Tightly Coupled (Тесносвязанный) |
| :--- | :--- | :--- |
| **Входные данные GNSS** | Готовые координаты и скорость $(x, y, z, v_x, v_y, v_z)$ из спутникового решения | Сырые псевдодальности и доплеровские сдвиги каждого отдельного спутника |
| **Неполное наблюдение спутников** | При отсутствии решения позиционирования остаётся инерциальный прогноз | Отдельные доступные измерения могут уточнять наблюдаемые компоненты состояния |
| **Сложность алгоритма** | Работа с готовыми оценками положения и движения | Требуются модели сырых наблюдений, ошибок часов и согласования времени |
| **Работа в застройке** | Важна достоверность внешнего решения | Можно проверять отдельные наблюдения, отражённые сигналы остаются проблемой |

## Локальный прогноз и периодическая коррекция

Ниже учебное сочетание прогноза по гироскопу и продольному ускорению с поправкой по спутниковому решению. Оси уже приведены к системе автомобиля, гравитация исключена. Положительное рыскание здесь определено по часовой стрелке, курс отсчитывается от севера в радианах. По одному направлению гравитации нельзя восстановить поворот вокруг вертикали.

Коэффициент доверия — эвристика. Он не обновляет ковариацию, как [[Фильтр Калмана (Kalman Filter, EKF) для сглаживания координат|фильтр Калмана]]. Данные подаются по порядку времени измерения. Прогноз ограничен короткими шагами. После разрыва начните с нового достоверного фикса и вызовите `initialize`.

```typescript
export interface ImuSample {
  gyroZ: number;       // рад/с (рыскание/yaw)
  accelX: number;      // м/с² (продольное ускорение автомобиля)
  accelY: number;      // м/с² (боковое ускорение)
  dtSeconds: number;   // интервал дискретизации (e.g. 0.01s)
}

export interface GnssSample {
  lat: number;
  lon: number;
  speedMps: number;
  headingRad: number;
  accuracy: number;    // точность в метрах
}

export class DeadReckoningEngine {
  private currentLat: number = 0;
  private currentLon: number = 0;
  private heading: number = 0;       // радианы
  private velocity: number = 0;      // м/с
  private gyroBiasZ = 0; // подставьте оценку после калибровки в рад/с
  private ready = false;
  private wrap(d: number, turn: number) {
    return ((d + turn / 2) % turn + turn) % turn - turn / 2;
  }

  private readonly METERS_PER_DEG_LAT = 111132.954;

  public initialize(lat: number, lon: number, headingRad: number, speedMps: number): void {
    if (![lat, lon, headingRad, speedMps].every(Number.isFinite) ||
        Math.abs(lat) >= 85 || Math.abs(lon) > 180 || speedMps < 0) throw new RangeError("Фикс");
    this.ready = true;
    this.currentLat = lat;
    this.currentLon = lon;
    this.heading = headingRad;
    this.velocity = speedMps;
  }

  /**
   * Шаг предсказания по инерциальным данным (100 Гц)
   */
  public predictByImu(imu: ImuSample): { lat: number; lon: number; heading: number; speed: number } {
    if (!this.ready || ![imu.gyroZ, imu.accelX, imu.dtSeconds].every(Number.isFinite) ||
        imu.dtSeconds <= 0 || imu.dtSeconds > .5 || Math.abs(this.currentLat) >= 85) {
      this.ready = false;
      throw new RangeError("Нужен новый опорный фикс");
    }
    // 1. Коррекция гироскопа на смещение и интеграция угла
    const correctedGyro = imu.gyroZ - this.gyroBiasZ;
    this.heading += correctedGyro * imu.dtSeconds;
    this.heading = this.wrap(this.heading, 2 * Math.PI);

    // 2. Интеграция продольного ускорения в скорость (с защитой от отрицательной скорости назад)
    this.velocity = Math.max(0, this.velocity + imu.accelX * imu.dtSeconds);

    // 3. Вычисление перемещения в метрах
    const distance = this.velocity * imu.dtSeconds;
    const dNorth = distance * Math.cos(this.heading);
    const dEast = distance * Math.sin(this.heading);

    // 4. Перевод смещения в метрах в градусы WGS84
    const dLat = dNorth / this.METERS_PER_DEG_LAT;
    const metersPerDegLon = this.METERS_PER_DEG_LAT * Math.cos(this.currentLat * (Math.PI / 180));
    const dLon = dEast / metersPerDegLon;

    this.currentLat += dLat;
    this.currentLon = this.wrap(this.currentLon + dLon, 360);

    return {
      lat: this.currentLat,
      lon: this.currentLon,
      heading: this.heading,
      speed: this.velocity,
    };
  }

  /**
   * Шаг коррекции по пришедшему GNSS фиксу (1-5 Гц)
   */
  public updateByGnss(gnss: GnssSample): void {
    if (!this.ready || ![gnss.lat, gnss.lon, gnss.accuracy, gnss.speedMps].every(Number.isFinite)
        || Math.abs(gnss.lat) >= 85 || Math.abs(gnss.lon) > 180 || gnss.speedMps < 0
        || gnss.accuracy < 0 || gnss.accuracy > 15) {
      return;
    }

    // Коэффициент доверия (чем точнее GNSS, тем выше вес)
    const weight = Math.min(0.8, Math.max(0.1, 5.0 / (gnss.accuracy + 5.0)));

    // Мягкая коррекция координат (интерполяция)
    this.currentLat = this.currentLat * (1 - weight) + gnss.lat * weight;
    const delta = this.wrap(gnss.lon - this.currentLon, 360);
    this.currentLon = this.wrap(this.currentLon + weight * delta, 360);

    // Коррекция скорости
    this.velocity = this.velocity * 0.7 + gnss.speedMps * 0.3;

    // Поправка курса движения при достаточной скорости
    if (gnss.speedMps > 5.0 && Number.isFinite(gnss.headingRad)) {
      const turn = 2 * Math.PI;
      const headingDiff = this.wrap(gnss.headingRad - this.heading, turn);
      this.heading = this.wrap(this.heading + headingDiff * 0.2, turn);
    }
  }
}
```

---

## Контрольные наблюдения

У начальной долготы 179,9999° и следующей −179,9999° при `accuracy = 5` вес равен 0,5. Результат находится на антимеридиане. Курс 359° при следующей оценке 1° корректируется на +0,4°, если скорость превышает 5 м/с. Поправка курса не оценивает систематическое смещение гироскопа.

Отсутствие заметного ускорения возможно и при равномерном движении. Для обнуления скорости нужны дополнительные признаки неподвижности. Сравните с [[Детекция остановок (Stop Detection) и сегментация поездок|детекцией стоянки]]. Ограничение отдельного шага не ограничивает суммарную длительность слепого прогноза. Установите срок доверия к прогнозу по характеру датчика и покажите пользователю возраст последнего подтверждённого измерения.

[[Dead Reckoning и интерполяция на клиенте (Linear, Spline, Lerp)]] · [[Поворот, стоянка и разрыв GPS-трека]]
