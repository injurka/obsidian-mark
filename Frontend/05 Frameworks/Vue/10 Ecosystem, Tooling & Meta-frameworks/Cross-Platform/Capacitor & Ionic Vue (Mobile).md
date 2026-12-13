---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/cross-platform
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Capacitor & Ionic Vue (Mobile)

Capacitor упаковывает веб-приложение в нативный контейнер и даёт JS-мост к API телефона; Ionic Vue — UI-кит, который делает это приложение похожим на нативное. Вместе они позволяют выпустить iOS- и Android-приложение из той же кодовой базы, что и веб, ценой WebView-рендеринга вместо нативных виджетов.

> [!info] Актуально на декабрь 2026: `@capacitor/core` **9.2.0**, `@ionic/vue` **9.1.0**. Capacitor 9 требует Node ≥ 24, минимальный iOS — 16, Android `compileSdk`/`targetSdk` — 37. Cordova-слой теперь опционален.

## Архитектура

Схема: приложение остаётся веб-страницей, а нативность добавляется мостом и плагинами.

```mermaid
flowchart TD
    subgraph WEB["Web-слой (Vue + Ionic)"]
        VUE["Vue 3 приложение"]
        ION["Ionic-компоненты"]
        PLUG["JS-обёртки плагинов"]
    end
    subgraph NATIVE["Нативный контейнер"]
        WK["WKWebView (iOS)"]
        WV["Android WebView"]
        BRIDGE["Capacitor bridge"]
        SDK["Плагины: Camera, Filesystem, Push"]
    end
    VUE --> ION
    VUE --> PLUG
    PLUG -->|"postMessage / JSON"| BRIDGE
    BRIDGE --> SDK
    SDK -->|"результат"| BRIDGE
    BRIDGE --> PLUG
    ION --> WK
    ION --> WV
```

Три уровня — Vue-приложение, JS-обёртки плагинов и нативный код; всё, что не покрыто плагином, для веба недоступно.

Ключевое следствие: **Capacitor не компилирует Vue в нативный код.** Внутри — тот же браузер, только без адресной строки и с доступом к API через мост.

## Установка и структура

```bash
npm i @capacitor/core @capacitor/cli
npx cap init "Insight Book" app.insightbook.mobile --web-dir dist

npm i @ionic/vue @ionic/vue-router
npm i @capacitor/camera @capacitor/preferences @capacitor/push-notifications

npm run build            # сначала веб-сборка
npx cap add ios
npx cap add android
npx cap sync             # копирует dist и обновляет нативные зависимости
```

```bash
android/  ios/           # нативные проекты, коммитятся в репозиторий
capacitor.config.ts
dist/                    # webDir — то, что уезжает в контейнер
```

```ts
// capacitor.config.ts
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.insightbook.mobile',
  appName: 'Insight Book',
  webDir: 'dist',
  // только для отладки на устройстве: приложение грузит dev-сервер
  server: { url: 'http://192.168.1.10:5173', cleartext: true },
}

export default config
```

`npx cap sync` запускается после каждой веб-сборки: без него в контейнере останется старый `dist`. `server.url` держи только локально — в сторе приложение с внешним dev-сервером не примут.

## Ionic Vue: каркас приложения

```ts
// src/main.ts
import { createApp } from 'vue'
import { IonicVue } from '@ionic/vue'
import App from './App.vue'
import router from './router'

import '@ionic/vue/css/core.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
import '@ionic/vue/css/palettes/dark.system.css'

createApp(App).use(IonicVue).use(router).mount('#app')
```

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from '@ionic/vue-router'
import Home from '../views/HomePage.vue'

export default createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [{ path: '/', component: Home }],
})
```

- `IonApp` → `IonRouterOutlet` → `IonPage` — обязательная иерархия: без `IonPage` не работают переходы и safe-area.
- Роутер берётся из `@ionic/vue-router`: он сохраняет стеки страниц и анимации переходов, обычный `vue-router` этого не даёт.
- Хуки страницы: `onIonViewWillEnter`, `onIonViewDidEnter`, `onIonViewWillLeave` — вызываются при переходах, в отличие от `onMounted` (один раз).

## Нативные API через плагины

```ts
// src/composables/usePhoto.ts
import { ref } from 'vue'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'

export function usePhoto() {
  const photo = ref<string | null>(null)
  const error = ref<string | null>(null)

  async function takePhoto() {
    try {
      const image = await Camera.getPhoto({
        quality: 80,
        resultType: CameraResultType.Uri,
        source: CameraSource.Camera,
      })
      photo.value = image.webPath ?? null
    } catch (e) {
      // пользователь нажал «отмена» — это не ошибка приложения
      error.value = e instanceof Error ? e.message : String(e)
    }
  }

  return { photo, error, takePhoto }
}
```

| Задача | Плагин |
|---|---|
| Камера и галерея | `@capacitor/camera` |
| Файлы | `@capacitor/filesystem` |
| Ключ-значение | `@capacitor/preferences` |
| Push | `@capacitor/push-notifications` |
| Вибрация, статус-бар, клавиатура | `@capacitor/haptics`, `status-bar`, `keyboard` |

Разрешения объявляются в нативных файлах: `Info.plist` (`NSCameraUsageDescription`) для iOS и `AndroidManifest.xml` — для Android. Плагины требуют их явно; без записи приложение упадёт при первом вызове.

## Сборка релиза

| Шаг | iOS | Android |
|---|---|---|
| Открыть проект | `npx cap open ios` | `npx cap open android` |
| Подпись | сертификат + provisioning в Xcode | keystore в `build.gradle` |
| Артефакт | `.ipa` через Xcode Organizer / TestFlight | `.aab` для Google Play |
| Минимумы | iOS 16+ | targetSdk 37 |
| Иконки и splash | `@capacitor/assets` из одного исходника | то же |

Порядок один: `npm run build` → `npx cap sync` → сборка в Xcode/Android Studio. Живая перезагрузка на устройстве — `npx cap run ios --url http://192.168.1.10:5173` (в Capacitor 9 отдельные флаги `--live-reload`, `--host`, `--port` слиты в один `--url`).

## Отличия от PWA

| | Capacitor + Ionic | PWA |
|---|---|---|
| Установка | App Store / Google Play | «Добавить на главный экран» |
| Доступ к API | камера, BT, файлы, push — через плагины | частично, зависит от браузера |
| Обновления | ревью стора, дни | мгновенно, при следующем визите |
| Офлайн | всегда, ассеты внутри | service worker + кэш |
| Размер | 20–60 МБ и выше | единицы МБ |

PWA дешевле в поддержке, но на iOS ограничена: нет нормального push до недавнего времени, нет фоновой работы, «установка» — через меню Safari.

## Ограничения производительности

- **WebView-рендеринг.** Сложные списки и анимации идут через браузерный движок: на бюджетных Android это заметно. Виртуализируй длинные списки (`@tanstack/vue-virtual`) и не держи сотни DOM-узлов.
- **Мост — не бесплатный.** Каждый вызов плагина — асинхронный `postMessage` с JSON-сериализацией. Массовые вызовы (например, чтение 1000 файлов по одному) лучше заменить одним batch-методом.
- **Память и старт.** iOS убивает WebView при перерасходе, поэтому большие картинки ресайзь до вставки в `<img>`; холодный старт — это контейнер плюс загрузка JS, держи бандл небольшим и деля его по маршрутам.
- **Анимации.** `transform`/`opacity` композитятся, `width`/`top` — нет. Переходы Ionic оптимизированы, кастомные проверяй на реальном устройстве.

## Как проходит вызов плагина

Схема: путь от нажатия кнопки до нативного API и обратно.

```mermaid
sequenceDiagram
    participant U as Пользователь
    participant V as Vue-компонент
    participant P as "JS-плагин Camera"
    participant B as "Capacitor bridge"
    participant N as "Нативный API"
    U->>V: тап по кнопке
    V->>P: Camera.getPhoto(options)
    P->>B: postMessage с id вызова
    B->>N: запрос разрешения и камеры
    N-->>B: файл или отказ
    B-->>P: resolve по id
    P-->>V: Photo с webPath
    V-->>U: превью в template
```

Каждый вызов асинхронен и сопоставляется по id — поэтому «зависший» промис чаще всего означает отказ в разрешении, а не баг моста.

## Связанное

- [[Service Workers & PWA (Vite PWA)]]
- [[Tauri & Electron (Desktop)]]
- [[Vue Router 5]]
- [[Vite & Rolldown]]
