# Воспроизведение трека (Playback Controller со слайдером и перемоткой)

> [!info] Навигация
> Родительский раздел: [[GPS & Tracking MOC]]

## Анатомия плеера исторических треков (History Player)

В диспетчерских сервисах и аналитических платформах одной из самых частых задач является ретроспективный разбор рейса:
- Анализ инцидентов (превышение скорости, съезд с маршрута, слив топлива).
- Просмотр перемещения курьера клиентом за прошедшие сутки.
- Разбор тренировки спортсмена в Strava/Garmin Connect.

Для этого создается компонент **Track Playback Controller**, состоящий из:
1. Временной шкалы со слайдером (`<input type="range">` или кастомный Canvas-таймлайн).
2. Кнопок управления: Play / Pause / Fast Forward ($1\times, 2\times, 5\times, 10\times, 60\times$).
3. Прогрессивного «растущего» следа пройденного пути.
4. Синхронизированного графика телеметрии (скорость, высота, уровень топлива) с вертикальным визиром времени.

```mermaid
flowchart TD
    subgraph UIControls ["Пользовательский интерфейс"]
        PlayBtn["Кнопка Play / Pause"]
        SpeedSelect["Скорость (1x, 5x, 10x)"]
        Slider["Временной слайдер (Scrubber)"]
    end

    subgraph PlaybackCore ["Движок воспроизведения (RAF Clock)"]
        VirtualClock["Виртуальные часы (Virtual Epoch Time)"]
        BinarySearch["Бинарный поиск интервала [Point_i, Point_i+1]"]
        TimeLerp["Временной Lerp позиции и угла"]
    end

    subgraph Views ["Синхронизированные визуализации"]
        CarMarker["Маркер на карте MapLibre"]
        Breadcrumb["Отрисовка пройденного хвоста"]
        ChartCursor["Визир на графике Chart.js / ECharts"]
    end

    PlayBtn --> VirtualClock
    SpeedSelect --> VirtualClock
    Slider -->|"Перемотка (Seek)"| VirtualClock
    VirtualClock --> BinarySearch --> TimeLerp
    TimeLerp --> CarMarker
    TimeLerp --> Breadcrumb
    TimeLerp --> ChartCursor
```

---

## Архитектура виртуальных часов и бинарного поиска

В историческом треке точки распределены неравномерно по времени (на трассе интервал может быть секундным, при потере сигнала возникает разрыв).
Поэтому нельзя просто двигаться по индексам массива `points[index++]`. Движок воспроизведения должен оперировать **виртуальным временем (Virtual Timestamp)**.

### Алгоритм поиска текущего положения:
1. Текущее виртуальное время:
   $$T_{\text{virtual}} = T_{\text{start}} + \Delta t_{\text{real}} \times \text{PlaybackSpeed}$$
2. С помощью **бинарного поиска ($O(\log N)$)** в отсортированном массиве меток времени находим пару соседних точек $P_k$ и $P_{k+1}$, таких что:
   $$t_k \le T_{\text{virtual}} \le t_{k+1}$$
3. Вычисляем локальный временной прогресс:
   $$\alpha = \frac{T_{\text{virtual}} - t_k}{t_{k+1} - t_k}$$
4. Интерполируем координату и угол:
   $$P_{\text{current}} = \operatorname{lerp}(P_k, P_{k+1}, \alpha)$$
   $$\theta_{\text{current}} = \operatorname{lerpAngle}(\theta_k, \theta_{k+1}, \alpha)$$

---

## Контракт воспроизведения

Сохраните функции из [[Dead Reckoning и интерполяция на клиенте (Linear, Spline, Lerp)|интерполяции координат]] и [[Сглаживание курсора и угла поворота (Bearing) без переворотов через 360 градусов|курса]] как `DeadReckoning.ts` и `BearingSmoothing.ts`. Движок принимает метки в миллисекундах, координаты в градусах и скорость в км/ч. На интервале свыше 15 с или при смене сегмента часы продолжают идти. Внутри пропуска оставляем маркер на предыдущем измерении и показываем признак `gap`. У точной метки следующего измерения маркер снова отображает известную позицию.

## TrackPlaybackEngine на TypeScript

```typescript
import { lerpCoord } from './DeadReckoning';
import { lerpAngle } from './BearingSmoothing';

export interface PlaybackPoint {
  timestamp: number; // UNIX ms
  lng: number;
  lat: number;
  bearing: number;
  speedKmh: number;
  altitudeMeters?: number;
  segment?: number;
  stopped?: boolean;
}

export interface PlaybackState {
  currentTimestamp: number;
  progress01: number; // 0.0 .. 1.0
  coords: [number, number];
  bearing: number;
  speedKmh: number;
  currentIndex: number;
  gap: boolean;
  isPlaying: boolean;
}

export class TrackPlaybackEngine {
  private points: PlaybackPoint[] = [];
  private startTime: number = 0;
  private endTime: number = 0;

  private currentVirtualTime: number = 0;
  private playbackMultiplier: number = 1.0;
  private isPlaying: boolean = false;
  private lastRafTime: number = 0;
  private rafId: number | null = null;

  constructor(private readonly onUpdate: (state: PlaybackState) => void) {}

  public loadTrack(points: PlaybackPoint[]): void {
    if (!points.every(p => [p.timestamp, p.lng, p.lat, p.bearing, p.speedKmh].every(Number.isFinite))) {
      throw new RangeError("Некорректная точка");
    }
    const unique = [...new Map(points.map(p => [p.timestamp, p] as const)).values()];
    if (unique.length < 2) throw new RangeError("Нужны две разные метки времени");
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.isPlaying = false;
    this.points = unique.sort((a, b) => a.timestamp - b.timestamp);
    this.startTime = this.points[0].timestamp;
    this.endTime = this.points[this.points.length - 1].timestamp;
    this.seek(this.startTime);
  }

  public play(): void {
    if (this.isPlaying || !this.points.length) return;
    if (this.currentVirtualTime >= this.endTime) {
      this.currentVirtualTime = this.startTime;
    }
    this.isPlaying = true;
    this.lastRafTime = performance.now();
    this.startLoop();
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.emitState();
  }

  public setSpeed(multiplier: number): void {
    if (!Number.isFinite(multiplier) || multiplier <= 0) throw new RangeError("Скорость");
    this.playbackMultiplier = multiplier;
  }

  public seek(targetTimestamp: number): void {
    if (!this.points.length || !Number.isFinite(targetTimestamp)) return;
    if (this.isPlaying) this.lastRafTime = performance.now();
    this.currentVirtualTime = Math.max(this.startTime, Math.min(this.endTime, targetTimestamp));
    this.emitState();
  }

  public seekProgress(progress01: number): void {
    const clamped = Math.max(0, Math.min(1, progress01));
    const targetTime = this.startTime + (this.endTime - this.startTime) * clamped;
    this.seek(targetTime);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (!this.isPlaying) return;

      const deltaRealMs = Math.max(0, now - this.lastRafTime);
      this.lastRafTime = Math.max(now, this.lastRafTime);

      // Продвигаем виртуальное время с учетом множителя скорости
      this.currentVirtualTime += deltaRealMs * this.playbackMultiplier;

      if (this.currentVirtualTime >= this.endTime) {
        this.currentVirtualTime = this.endTime;
        this.pause();
        return;
      }

      this.emitState();
      if (this.isPlaying) this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  // Быстрый бинарный поиск отрезка времени O(log N)
  private findSegmentIndex(time: number): number {
    let low = 0, high = this.points.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (this.points[mid].timestamp <= time) low = mid + 1;
      else high = mid;
    }
    return Math.max(0, low - 1);
  }

  private emitState(): void {
    if (!this.points.length) return;
    const idx = this.findSegmentIndex(this.currentVirtualTime);
    const p1 = this.points[idx];
    const p2 = this.points[idx + 1] ?? p1;
    const timeSpan = p2.timestamp - p1.timestamp;
    const gap = this.currentVirtualTime > p1.timestamp &&
      (timeSpan > 15000 || p1.segment !== p2.segment);
    const holding = !!p1.stopped && !!p2.stopped;
    const alpha = !gap && !holding && timeSpan > 0
      ? (this.currentVirtualTime - p1.timestamp) / timeSpan : 0;

    const interpolatedPos = lerpCoord(
      { lng: p1.lng, lat: p1.lat },
      { lng: p2.lng, lat: p2.lat },
      alpha
    );
    const interpolatedBearing = lerpAngle(p1.bearing, p2.bearing, alpha);
    const interpolatedSpeed = p1.speedKmh + (p2.speedKmh - p1.speedKmh) * alpha;

    const totalDuration = this.endTime - this.startTime;
    const progress01 = totalDuration > 0 ? (this.currentVirtualTime - this.startTime) / totalDuration : 0;

    this.onUpdate({
      currentTimestamp: this.currentVirtualTime,
      progress01,
      coords: [interpolatedPos.lng, interpolatedPos.lat],
      bearing: interpolatedBearing,
      speedKmh: holding ? 0 : interpolatedSpeed,
      currentIndex: idx,
      gap,
      isPlaying: this.isPlaying
    });
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.isPlaying = false;
    this.points = [];
  }
}
```

---

## Синхронизация с UI (Vue 3 / React Integration)

Плеер легко привязывается к реактивному компоненту управления:

```vue
<template>
  <div class="playback-panel">
    <button @click="togglePlay">{{ isPlaying ? 'Pause' : 'Play' }}</button>
    <select v-model="speed" @change="onSpeedChange">
      <option :value="1">1x</option>
      <option :value="5">5x</option>
      <option :value="20">20x</option>
      <option :value="60">60x</option>
    </select>
    
    <!-- Таймлайн слайдер -->
    <input
      aria-label="Положение на треке"
      type="range"
      min="0"
      max="1"
      step="0.001"
      :value="progress"
      @input="onSliderInput"
    />
    
    <span class="telemetry-badge">{{ gap ? "Нет данных" : currentSpeed.toFixed(1) + " км/ч" }}</span>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';
import { TrackPlaybackEngine, type PlaybackPoint } from './TrackPlaybackEngine';
import type { Marker } from 'maplibre-gl';

const props = defineProps<{ points: PlaybackPoint[]; carMarker: Marker }>();
const gap = ref(false);

const progress = ref(0);
const isPlaying = ref(false);
const currentSpeed = ref(0);
const speed = ref(5);

const engine = new TrackPlaybackEngine((state) => {
  progress.value = state.progress01;
  isPlaying.value = state.isPlaying;
  currentSpeed.value = state.speedKmh;
  
  // Обновляем маркер автомобиля на карте
  gap.value = state.gap;
  props.carMarker.setLngLat(state.coords).setRotation(state.bearing);
});

engine.setSpeed(speed.value);
watch(() => props.points, points => engine.loadTrack(points), { immediate: true });
onUnmounted(() => engine.destroy());

function togglePlay() {
  if (isPlaying.value) engine.pause();
  else engine.play();
}

function onSliderInput(e: Event) {
  const val = Number((e.target as HTMLInputElement).value);
  engine.seekProgress(val);
}

function onSpeedChange() {
  engine.setSpeed(speed.value);
}
</script>
```

## Проверка перемотки

Используйте точки с метками 0, 2000 и 22000 мс и долготами 179°, −179°, −178°. В 1000 мс маркер находится на антимеридиане. В 2000 мс он показывает измерение −179°. В 10000 мс положение сохранено, скорость скрыта и `gap` равен `true`. На 22000 мс появляется последняя координата без признака пропуска. Если поступило несколько записей с одной меткой времени, движок берёт последнюю из входного массива.

Передавайте в компонент новый массив как минимум из двух разных временных меток. На промежутке стоянки используйте заранее зафиксированные позиции из [[Фильтр Калмана (Kalman Filter, EKF) для сглаживания координат|фильтра]]. Линию и график в период пропуска разрывайте. Следующая точка после разрыва не доказывает траекторию между ними.

[[Поворот, стоянка и разрыв GPS-трека]] · [[Детекция остановок (Stop Detection) и сегментация поездок]]
