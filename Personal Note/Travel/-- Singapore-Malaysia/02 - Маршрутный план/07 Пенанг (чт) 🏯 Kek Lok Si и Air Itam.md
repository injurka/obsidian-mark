---
day: 8
cssclasses: activity-timeline
date: "2027-01-07"
weekday: "Четверг"
title: "Kek Lok Si и рынок Air Itam"
location: "Джорджтаун ➔ Air Itam ➔ Kek Lok Si ➔ Джорджтаун"
phase: "🌴 Отпуск"
accommodation: "B Street Hotel"
highlight: >-
  Утром рынок у подножия холма, затем террасы и пагода Kek Lok Si, после обеда свободное время в городе.
is_ready: false
mode: vacation
base_city: Джорджтаун
transport_types: [bus, walk]
booking_status: planned
---

# 🗓️ День 07 — Kek Lok Si и рынок Air Itam

## Важная подготовка и городская / скоростная логистика

> [!IMPORTANT] Главная точка дня — храм и наличные
> * До Air Itam едем на Rapid Penang 204 (нужна карта Touch ’n Go или наличные без сдачи). Фуникулёр Penang Hill закрыт 4–10 января на техобслуживание.
> * **Kek Lok Si** открыт ежедневно **08:30–17:30**. Основная территория бесплатна; вход в Пагоду десяти тысяч будд — **RM2**, наклонный лифт-подъёмник (inclined lift) к статуе Гуаньинь — **RM8 в одну сторону / RM16 туда-обратно** (кассы принимают **только наличные MYR**, укладывается в дневной лимит RM20). [Kek Lok Si](https://mypenang.gov.my/view_directory.php?id=c2pkMG9tMEw2UUwzUk1hVTNWV3ZXZz09) · [Penang Hill](https://corporate.penanghill.gov.my/images/images/Press_Release/2026/ENG_-_PENYELENGARAAN_BERJADUAL_TAHUNAN_KALI_PERTAMA_2027.pdf#page=1)

---

## Маршрут

### Утро · от KOMTAR к храму

* **08:00 - 08:45** — Завтрак и дорога до KOMTAR:
    * Взять воду и одежду, закрывающую плечи и колени. До KOMTAR дойти пешком, маршрут и обратную остановку сохранить офлайн.
    * _Маршрут на карте_: [B Street Hotel George Town → KOMTAR Bus Terminal Penang](https://www.google.com/maps/dir/?api=1&origin=B+Street+Hotel+George+Town&destination=KOMTAR+Bus+Terminal+Penang&travelmode=walking)

* **08:45 - 10:00** — Автобус 204 до Air Itam:
    * У водителя уточнить остановку для Kek Lok Si. Выйти в Air Itam и сначала отметить обратную остановку в сторону KOMTAR. [Схема Rapid Penang](https://myrapid.com.my/bus-train/rapid-penang/)
    * _Ссылка на локацию_: [Google Maps: Air Itam Market Penang](https://maps.google.com/?q=Air+Itam+Market+Penang)

```transport
type: bus
title: "Rapid Penang 204 · Penang Hill"

routes:
  - from: "KOMTAR"
    to: "Air Itam, остановка для Kek Lok Si"
    route: "KOMTAR → Air Itam, остановка для Kek Lok Si"
    code: "204"
    operator: "Rapid Penang"
    direction: "Penang Hill"
```

* **10:00 - 12:30** — Террасы и пагода Kek Lok Si:
    * Подняться от рынка через торговую лестницу к крупнейшему буддийскому комплексу Малайзии (основан в 1891 году). Осмотреть черепаший пруд, главные молельные залы и подняться на 7-ярусную **Пагоду десяти тысяч будд (Ban Po Thar, RM2)**, сочетающую китайское основание, тайский средний ярус и бирманский шпиль. Затем на наклонном лифте (**RM16 туда-обратно**, наличные) подняться к 36,5-метровой бронзовой статуе богини Гуаньинь под гранитным павильоном с панорамой острова. В ливень ограничиться нижними дворами и пагодой.
    * _Ссылка на локацию_: [Google Maps: Kek Lok Si Temple Penang](https://maps.google.com/?q=Kek+Lok+Si+Temple+Penang)<iframe src="https://maps.google.com/maps?q=Kek+Lok+Si+Temple+Penang&amp;output=embed" style="width: 100%; min-width: 100%; height: 350px; display: block; border: 0; border-radius: 8px; margin-top: 10px; margin-bottom: 15px;" loading="lazy"></iframe>
    * _Маршрут на карте_: [Air Itam Market Penang → Kek Lok Si Temple Penang](https://www.google.com/maps/dir/?api=1&origin=Air+Itam+Market+Penang&destination=Kek+Lok+Si+Temple+Penang&travelmode=walking)

### День · рынок и свободный остаток

* **12:30 - 13:40** — Обед у рынка Air Itam:
    * Спуститься к рынку тем же путём. Здесь работают культовые точки Пенанга: **Pasar Air Itam Laksa** (насыщенный кисло-острый рыбный бульон с тамариндом и мятой, обычно до ~17:00) и **Sister’s Curry Mee** (работает утром до ~13:00). Если рынок сворачивается, выбрать kopitiam на Jalan Pasar. Оплата преимущественно наличными.

* **13:40 - 15:00** — Автобус обратно в Джорджтаун:
    * Сесть на 204 в обратном направлении. Выйти у KOMTAR и вернуться в отель пешком. При ливне можно подождать под крышей в районе рынка перед посадкой.

```transport
type: bus
title: "Rapid Penang 204 · Weld Quay / Jeti"

routes:
  - from: "Air Itam"
    to: "KOMTAR"
    route: "Air Itam → KOMTAR"
    code: "204"
    operator: "Rapid Penang"
    direction: "Weld Quay / Jeti"
```

* **16:30 - 19:45** — Свободный вечер и ужин:
    * Оставить время на отдых, докупить воду и обед навынос на завтра. Если хочется выйти, пройти короткий круг через Campbell Street и поужинать в районе отеля. После ужина пешком вернуться в B Street Hotel.

---

## 💰 Финансовые затраты на день

* Транспорт: `202 ₽`.
* Питание: `907 ₽`.
* Входные билеты и активности (подъём и пагода, лимит): `403 ₽`.
* Связь: `0 ₽`.
* **Итого за день:** `1 512 ₽`.
* Проживание, авиабилеты и полис учтены отдельно в [[Финансы]].
