# Пайплайн requestAnimationFrame для непрерывного движения маркеров

[[GPS & Tracking MOC]]

Два автомобиля присылают точки независимо. Один передаёт координаты каждую секунду, другой замолчал в тоннеле. Удобно держать одну очередь отображения и планировать следующий кадр, только пока хотя бы один объект движется.

## Два разных времени

- `serverTimestamp` в миллисекундах определяет порядок измерений и разрыв трека. Важно, чтобы сервер сохранял момент фикса устройства.
- `performance.now()` и отметка кадра `requestAnimationFrame` нужны для длительности перехода на экране. У них иная точка отсчёта, чем у Unix-времени.
- `requestAnimationFrame` планирует один вызов перед отрисовкой. В фоновой вкладке кадры часто приостанавливаются. Таймеры тоже могут замедляться. Число вызовов не задаёт длительность поездки.

```mermaid
flowchart TD
  P["Новая цель"] --> O{"Свежая метка измерения?"}
  O -->|Нет| I["Игнорировать"]
  O -->|Да| G{"Первая точка или разрыв?"}
  G -->|Да| S["Установить без перелёта"]
  G -->|Нет| A["Переход от видимой позиции"]
  A --> F["Один кадр для всех объектов"]
  F --> N{"Остались переходы?"}
  N -->|Да| F
  N -->|Нет| W["Ждать следующий пакет"]
```

## Движок с отделённым выводом

В `DeadReckoning.ts` возьмите `lerpCoord` из [[Dead Reckoning и интерполяция на клиенте (Linear, Spline, Lerp)|интерполяции]]. В `BearingSmoothing.ts` — `lerpAngle` из [[Сглаживание курсора и угла поворота (Bearing) без переворотов через 360 градусов|углового сглаживания]]. Метод `draw` передаётся снаружи, поэтому одну и ту же логику можно проверить без карты.

```typescript
import { lerpCoord, type LngLat } from "./DeadReckoning";
import { lerpAngle } from "./BearingSmoothing";

type Frame = LngLat & { bearing: number };
type Fix = Frame & { id: string; serverTimestamp: number; stopped?: boolean };
type Motion = {
  from: Frame; to: Frame; shown: Frame;
  measured: number; start: number; duration: number;
};

export class MarkerAnimationPipeline {
  private items = new Map<string, Motion>();
  private raf: number | null = null;
  constructor(private draw: (id: string, value: Frame) => void) {}

  pushVehicleTarget(fix: Fix) {
    const { id, lng, lat, bearing, serverTimestamp: t } = fix;
    if (![lng, lat, bearing, t].every(Number.isFinite)) return;
    const old = this.items.get(id);
    const dt = old ? t - old.measured : Infinity;
    if (dt <= 0) return;
    const to = { lng, lat, bearing };
    const immediate = !old || dt > 15000 || fix.stopped;
    const from = old && !immediate ? old.shown : to;
    const duration = immediate ? 0 : Math.min(dt, 3000);
    this.items.set(id, { from, to, shown: from, measured: t,
                         start: performance.now(), duration });
    if (!duration) this.draw(id, to);
    else this.schedule();
  }

  private schedule() {
    if (this.raf === null) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = null;
    let pending = false;
    for (const [id, m] of this.items) {
      if (!m.duration) continue;
      const t = Math.max(0, Math.min(1, (now - m.start) / m.duration));
      m.shown = { ...lerpCoord(m.from, m.to, t),
                  bearing: lerpAngle(m.from.bearing, m.to.bearing, t) };
      if (t === 1) m.duration = 0;
      else pending = true;
      this.draw(id, m.shown);
    }
    if (pending && this.items.size) this.schedule();
  };

  removeVehicle(id: string) { this.items.delete(id); }
  destroy() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.items.clear();
  }
}
```

```typescript
const pipeline = new MarkerAnimationPipeline((id, p) => {
  markers.get(id)?.setLngLat([p.lng, p.lat]).setRotation(p.bearing);
});
```

Реестром `markers` владеет карта. При снятии объекта удалите его и из очереди, и с карты. Для `stopped` передавайте уже зафиксированную позицию и последний подтверждённый курс. Если отдавать каждую сырую координату остановки, мгновенная установка сохранит дрожание приёмника.

## Проверка с управляемыми часами

Подайте 179° и курс 355°, затем спустя 2000 мс по времени измерений — −179° и 5°. Через 1000 мс после второй команды ожидаются −180° и 0°. Повтор того же пакета не перезапускает анимацию. После окончания перехода новых кадров нет. Точка через 16 с устанавливается сразу.

Это визуальное догоняющее движение. Оно вносит задержку относительно измерения. Для синхронного просмотра истории у нескольких объектов используйте [[Воспроизведение трека (Playback Controller со слайдером и перемоткой)|общие виртуальные часы]]. Для большого числа неподвижных объектов стоит отдельно хранить набор активных переходов.

[MDN о кадрах](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) · [Монотонное время](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now)
