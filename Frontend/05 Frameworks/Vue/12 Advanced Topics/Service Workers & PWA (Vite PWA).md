---
type: note
tags:
  - vue/advanced
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Service Workers & PWA (Vite PWA)

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor — RC). `vite-plugin-pwa` 2.0.0 (Workbox 7), Vite 8.4.2. Web Push в Safari — с iOS 16.4 и только для установленного приложения.

**Service Worker** — фоновый скрипт-посредник между страницей и сетью: перехватывает `fetch`, отдаёт ответы из Cache Storage, живёт дольше вкладки (нужен для push и background sync). **PWA** — сайт плюс манифест и service worker: ставится на домашний экран, открывается без адресной строки, работает офлайн. В Vue-проекте обвязку собирает `vite-plugin-pwa`: генерирует `sw.js`, `manifest.webmanifest`, код регистрации и хук «доступна новая версия».

## Жизненный цикл service worker

Схема: состояния воркера от регистрации до замены новой версией — видно, почему новая версия «застревает» в `waiting` и что её активирует.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Installing: register
  Installing --> Waiting: install ок
  Installing --> Redundant: ошибка
  Waiting --> Activating: skipWaiting
  Activating --> Activated: activate
  Activated --> Redundant: вытеснен
  Activated --> Waiting: новый sw.js
```

- Браузер проверяет `sw.js` при навигации и примерно раз в сутки; вручную — `registration.update()`.
- Пока старая вкладка открыта, новый воркер ждёт в `Waiting`. `self.skipWaiting()` активирует сразу, но старый код страницы останется работать с новыми кэшами — классические «смешанные версии».
- `clients.claim()` подчиняет новому воркеру уже открытые страницы без перезагрузки.
- `install` обязан кэшировать нужное через `event.waitUntil`, иначе воркер не установится.

## Стратегии кэширования

| Стратегия | Что кэшировать | Плюс | Минус |
|---|---|---|---|
| `CacheFirst` | шрифты, картинки, хешированные чанки | мгновенно, ноль сети | устаревает без смены URL |
| `NetworkFirst` | API, HTML-навигация | свежесть | ждёт сеть, нужен `networkTimeoutSeconds` |
| `StaleWhileRevalidate` | справочники, аватары | мгновенно + фон обновляет | один запрос отдаёт старьё |
| `CacheOnly` | precache-ассеты | предсказуемо | обновление только с новым SW |
| `NetworkOnly` | POST/PUT, платежи, авторизация | никаких сюрпризов | офлайн-фолбэка нет |

`POST` не кэшируется никогда; офлайн-мутации возможны только через Background Sync (Chromium) и требуют идемпотентности на сервере.

## `vite-plugin-pwa` 2.0: generateSW vs injectManifest

| | `generateSW` | `injectManifest` |
|---|---|---|
| Кто пишет `sw.js` | Workbox генерирует целиком | вы пишете `src/sw.ts`, плагин вставляет список файлов |
| Кастомная логика | только через `runtimeCaching` | любая: push, sync, свои стратегии |
| Workbox в бандле | не нужен | нужен (`workbox-precaching`, `workbox-routing`) |
| Когда брать | SPA со стандартным кэшем | push, background sync, тонкая настройка |

### Пример конфига (generateSW)

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'prompt', // 'autoUpdate' — молча подменяет воркер
      manifest: {
        name: 'Insight Book',
        short_name: 'Insight',
        theme_color: '#0f172a',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//], // API не отдаём как HTML
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.example\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 50, maxAgeSeconds: 86_400 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
```

`display: 'standalone'` убирает адресную строку; `theme_color` красит статус-бар; `maskable`-иконка нужна Android, иначе её обрежут. Картинки кэшируются отдельной записью с `CacheFirst` и `expiration` по тому же принципу.

### Пример конфига (injectManifest)

В конфиге: `strategies: 'injectManifest'`, `srcDir: 'src'`, `filename: 'sw.ts'` и `injectManifest.globPatterns` — список файлов подставит сборка.

```ts
// src/sw.ts
/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string, revision: string | null }> // подставляет сборка
}

self.skipWaiting() // не ждать закрытия вкладок
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
```

## Обновление SW и UX

Молчаливая подмена воркера — причина жалоб «у меня старая версия». Рабочая схема: `registerType: 'prompt'`, баннер и активация по клику.

```vue
<!-- src/components/ReloadPrompt.vue -->
<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue'

const { needRefresh, updateServiceWorker } = useRegisterSW({ immediate: true })

const applyUpdate = () => updateServiceWorker(true) // true — перезагрузить страницу
</script>

<template>
  <div v-if="needRefresh" class="prompt">
    Доступна новая версия.
    <button @click="applyUpdate">Обновить</button>
  </div>
</template>
```

Типы виртуальных модулей подключаются в `tsconfig.json`: `"types": ["vite-plugin-pwa/client"]`.

## Offline fallback

- SPA: `navigateFallback: '/index.html'` плюс `navigateFallbackDenylist` для API — офлайн открывается оболочка, данные догружаются позже.
- Отдельная страница: `offline.html` в `includeAssets` и `navigateFallback: '/offline.html'`; html обязан попасть в `globPatterns`.
- Для данных держи последнюю успешную копию в IndexedDB и показывай её с плашкой «данные от 12:40», а не пустой экран.

## Push-уведомления

Нужны `injectManifest` (или второй SW), VAPID-ключи и разрешение, полученное по клику пользователя.

```ts
// main thread: подписка
const registration = await navigator.serviceWorker.ready
const subscription = await registration.pushManager.subscribe({
  userVisibleOnly: true, // без этого Chrome не подпишет
  applicationServerKey: vapidPublicKey, // Uint8Array из base64url
})
await fetch('/api/push/subscribe', { method: 'POST', body: JSON.stringify(subscription) })
```

```ts
// sw.ts: показ уведомления
self.addEventListener('push', (event) => {
  const payload = event.data?.json() ?? {}
  event.waitUntil(
    self.registration.showNotification(payload.title ?? 'Обновление', {
      body: payload.body,
      icon: '/pwa-192.png',
      data: { url: payload.url ?? '/' },
    }),
  )
})
```

Push без `showNotification` в Chromium считается «тихим» и ведёт к отзыву разрешения. На iOS push не работает, пока приложение не установлено. По клику на уведомление (`notificationclick`) открывай вкладку через `self.clients.openWindow(event.notification.data.url)`.

## Ограничения iOS

- Установка — только «Поделиться → На экран Домой»; `beforeinstallprompt` в Safari нет (он только в Chromium).
- Web Push — iOS 16.4+, только для установленного PWA, разрешение спрашивается по жесту.
- Storage отдельный от Safari и эвиктится при нехватке места; у сайта без установки локальные данные могут пропасть после 7 дней без визитов (ITP).
- Нет Background Sync и Periodic Background Sync — офлайн-очередь отправляется при следующем открытии.
- Агрессивный precache упирается в лимит хранилища — держи его минимальным.

> [!warning] `skipWaiting()` без перезагрузки страницы — источник багов «часть чанков старая». Активировал новый SW — перезагрузи вкладку или используй `registerType: 'prompt'`.

## Связанное

- [[Vite & Rolldown]] — сборка и ассеты, на которые опирается precache.
- [[Security: XSS, CSRF & CSP]] — CSP-`nonce` и почему SW не должен кэшировать приватные ответы.
- [[Performance Optimization]] — как PWA-кэш соотносится с Web Vitals.
- [[Vue Application & createApp]] — регистрация SW и монтирование приложения.
- [[Tauri & Electron (Desktop)]] — альтернатива PWA с доступом к системе.
