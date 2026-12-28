# Режимы слежения камеры (Follow mode, Heading-up vs North-up, Smooth lerping)

[[GPS & Tracking MOC]]

Позиция автомобиля обновляется раз в несколько секунд. Даже если значок перемещается плавно, резкая смена центра или курса двигает весь город под ним. Для камеры полезны собственная скорость сближения с целью, отдельный режим стоянки и возможность немедленно отдать управление пользователю.

```mermaid
stateDiagram-v2
  [*] --> Disabled
  Disabled --> NorthUp: Показать объект
  NorthUp --> HeadingUp: Следовать по курсу
  HeadingUp --> NorthUp: Вернуть север
  NorthUp --> Disabled: Жест пользователя
  HeadingUp --> Disabled: Жест пользователя
```

| Режим | Центр | Ориентация |
| --- | --- | --- |
| Свободный обзор | Выбирает пользователь | Выбирает пользователь |
| North-up | Следует за объектом | Север сверху, значок поворачивается |
| Heading-up | Следует за объектом с запасом обзора | Карта поворачивается по последнему надёжному курсу |

## Один шаг камеры

Для затухания с коэффициентом $\lambda$ в обратных секундах доля шага равна $1-e^{-\lambda\Delta t}$. Она зависит от времени между кадрами и сохраняет сходное поведение при разных частотах экрана. Разность долготы и разность курсов вычисляем по короткой дуге.

```typescript
import { getShortestAngleDelta } from "./BearingSmoothing";

type View = { lng: number; lat: number; bearing: number };
type Mode = "north" | "heading";

export function cameraStep(view: View, target: View, mode: Mode,
                           dtS: number, stopped: boolean, reset = false) {
  const k = reset ? 1 : 1 - Math.exp(-4.5 * Math.max(0, dtS));
  const lng = view.lng + getShortestAngleDelta(view.lng, target.lng) * k;
  const lat = view.lat + (target.lat - view.lat) * k;
  const desired = stopped ? view.bearing : target.bearing;
  const bearing = mode === "north" ? 0 :
    view.bearing + getShortestAngleDelta(view.bearing, desired) * k;
  return { lng, lat, bearing, pitch: mode === "north" ? 0 : 45 };
}
```

Исходный центр 179,9°, цель −179,9°. При половине пути центр достигает 180°. Здесь намеренно сохраняем непрерывную долготу камеры, например 180,1° вместо −179,9°, если карта поддерживает копии мира. Для публикации GeoJSON верните координату в стандартный диапазон. При смене объекта или разрыве сегмента передайте `reset=true`. Для долгой стоянки передавайте зафиксированную цель, иначе камера продолжит повторять шум координат.

## Подключение к MapLibre

```typescript
let following = true;
const takeControl = (event: { originalEvent?: unknown }) => {
  if (event.originalEvent) following = false;
};
map.on("dragstart", takeControl);
map.on("rotatestart", takeControl);
map.on("pitchstart", takeControl);

function drawCamera(target: View, mode: Mode, dtS: number, stopped: boolean, reset: boolean) {
  if (!following) return;
  const { lng, lat } = map.getCenter();
  const next = cameraStep({ lng, lat, bearing: map.getBearing() },
                          target, mode, dtS, stopped, reset);
  map.jumpTo({ center: [next.lng, next.lat], bearing: next.bearing, pitch: next.pitch });
}

function dispose() {
  map.off("dragstart", takeControl);
  map.off("rotatestart", takeControl);
  map.off("pitchstart", takeControl);
}
```

Вызывайте `drawCamera` из общего [[Пайплайн requestAnimationFrame для непрерывного движения маркеров|цикла кадра]]. Внешняя кнопка «Следовать» устанавливает `following = true`. Проверка `originalEvent` отделяет жест от программного изменения камеры. Не запускайте одновременно `easeTo` и обновление центра через `jumpTo` на каждом кадре. По завершении работы снимите обработчики.

## Как оставить больше места впереди

```mermaid
flowchart TD
  A["Верхний отступ 200 px"] --> C["Центр доступной области смещён вниз на 100 px"]
  B["Нижний отступ 200 px"] --> D["Центр смещён вверх на 100 px"]
```

При нулевом наклоне и симметричных боковых отступах `map.setPadding({top: 200, bottom: 0, left: 0, right: 0})` сдвигает точку фокуса вниз относительно центра холста. Учитывайте фактическую высоту экрана. При отключении режима верните прежние отступы. Проверьте вручную жест поворота, остановку и пересечение 180°.

[[Сглаживание курсора и угла поворота (Bearing) без переворотов через 360 градусов|Курс и кратчайшая дуга]] · [MapLibre Map](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/)
