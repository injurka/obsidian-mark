---
type: note
tags:
  - vue/async
level: senior
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Client-Side Rendering (CSR)

CSR — режим, при котором сервер отдаёт пустой HTML-шелл со ссылками на JS, а всю разметку строит браузер после загрузки, парсинга и выполнения бандла. Vue «из коробки» в Vite-проекте — это именно CSR.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode). Сборка — Vite 8.4 (Rolldown).

Схема: выбор между CSR, SSG и SSR по публичности контента и частоте его изменений.

```mermaid
flowchart TD
  Q{"Публичный контент и SEO?"} -->|"нет"| CSR["CSR, пустой шелл"]
  Q -->|"да"| Q2{"Данные меняются часто?"}
  Q2 -->|"нет"| SSG["SSG, HTML на билде"]
  Q2 -->|"да"| SSR["SSR, HTML на запрос"]
  SSG --> H["Гидрация готового HTML"]
  SSR --> H
  CSR --> APP["Интерактивное приложение"]
  H --> APP
```

## Что реально отдаёт сервер

```html
<!-- index.html: контента приложения здесь нет -->
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>App</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

```ts
// src/main.ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'

createApp(App).use(createPinia()).use(router).mount('#app')
```

Статический хостинг (S3 + CDN, GitHub Pages, Netlify) отдаёт этот файл за миллисекунды, потому что рендерить на сервере нечего.

## Путь до первой отрисовки

Waterfall в браузере выглядит так:

1. HTML (шелл) → браузер видит `<div id="app"></div>` — пустой экран.
2. Загрузка `main.ts` и его чанков (entry + vendor + роут).
3. Парсинг и выполнение: `createApp`, плагины, инициализация роутера.
4. Первый рендер Virtual DOM → появление разметки.
5. `onMounted` → запросы данных → второй рендер с контентом.

Каждый шаг ждёт предыдущий; на медленном мобильном это единицы секунд до полезного контента.

## Метрики: что видно в каждом случае

| Метрика | Что измеряет | Как ведёт себя CSR |
|---|---|---|
| **TTFB** | время до первого байта HTML | минимальный: статика с CDN, десятки мс |
| **FCP** | первая отрисовка хоть чего-то | приемлемый, но часто это пустой фон/спиннер в шелле |
| **LCP** | отрисовка главного контента | плохой: зависит от загрузки + выполнения JS и запроса данных |
| **TBT / INP** | блокировка main thread, отзывчивость | worst case: гидрации нет, но выполнение бандла блокирует ввод |
| **CLS** | сдвиги вёрстки | обычно низкий, если есть скелетоны фиксированного размера |

Ключевое: в CSR TTFB и LCP живут в разных мирах. Быстрый HTML ничего не значит, если бандл 400 КБ и первый запрос к API стартует только после его выполнения.

## Когда CSR достаточно

- Админки, CRM, дашборды, внутренние инструменты за логином — SEO не нужен, повторные визиты идут из кэша браузера.
- SPA с длинной сессией: после первой загрузки переходы мгновенные, серверный рендер почти не даёт выигрыша.
- PWA с офлайн-режимом: приложение всё равно грузится из Service Worker (см. [[Service Workers & PWA (Vite PWA)]]).
- Нативные обёртки (Tauri, Capacitor): «сервер» — это локальный файл, SSR физически невозможен.
- Прототипы и MVP, где важна скорость разработки, а не LCP.

## Когда пора переходить на SSR/SSG

| Сигнал | Почему CSR не тянет |
|---|---|
| Контентные страницы, блог, лендинги | поисковики и соцсети видят пустой шелл (Google рендерит JS, но с задержкой и не всегда) |
| E-commerce, карточки товаров | LCP и конверсия; превью в мессенджерах берутся из HTML |
| Аудитория на бюджетных Android и слабой сети | выполнение бандла дороже, чем готовая разметка |
| Нужны OG-теги на каждый URL | мета-теги должны быть в HTML, а не вставляться скриптом |
| LCP стабильно > 2.5 s на мобильных в поле | серверный HTML снимает JS из критического пути |

Обратный переход тоже нормален: маркетинговый сайт на SSG + приложение на CSR — гибрид, а не религия. См. [[Server-Side Rendering (SSR)]].

## Пример: Vite SPA с ленивыми роутами

```ts
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: Home },
    {
      path: '/reports',
      name: 'reports',
      // отдельный чанк: грузится при первом переходе
      component: () => import('../views/Reports.vue'),
    },
  ],
})
```

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <nav>
    <RouterLink to="/">Главная</RouterLink>
    <RouterLink to="/reports">Отчёты</RouterLink>
  </nav>
  <!-- Suspense здесь не нужен: роуты ленивые, но не async-компоненты -->
  <RouterView />
</template>
```

Ленивые роуты уменьшают entry-чанк, но не меняют природу CSR: до выполнения JS пользователь видит пустой `#app`. Дальнейшее дробление — [[Code Splitting & Chunking]] и [[Lazy Loading Routes]].

## Плюсы и минусы

| Плюсы | Минусы |
|---|---|
| Простейший деплой: статика на любом CDN, без Node-рантайма | Пустой HTML: плохой SEO и соцпревью без доп. работы |
| Нет серверных затрат и cold start | LCP зависит от бандла и сети, на слабых устройствах — секунды |
| После загрузки — мгновенные переходы, богатый стейт в памяти | Данные грузятся каскадом: HTML → JS → API |
| Один код на клиенте, нет изоморфности и hydration mismatch | Нет стриминга и раннего HTML; аналитика first paint размыта |
| Легко кэшировать: хешированные имена чанков, immutable | Доступность и печатные версии требуют JS |
| Отладка проще: нет двух окружений | Утечки памяти и «долгоживущее» SPA-состояние |

Вывод: CSR — дефолт для приложений за логином и десктопных инструментов; для публичного контента нужен серверный HTML (SSR/SSG), а не оптимизация спиннера.

## Связанное

- [[Async UI & Hydration]]
- [[Server-Side Rendering (SSR)]]
- [[Hydration Strategies & Lazy Hydration (Vue 3.5+)]]
- [[Vite & Rolldown]]
- [[Code Splitting & Chunking]]
