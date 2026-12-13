---
type: meta
tags:
  - vue/meta
  - vue/links
level: basic
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# Полезные ссылки (Vue)

Официальные источники, документация экосистемы и инструменты. Всё, что нужно, чтобы проверять факты самостоятельно, а не по памяти.

> [!warning] Осторожно с переводами
> Русская документация (`ru.vuejs.org`) и архив `v3.ru.vuejs.org` отстают от оригинала на годы. Для актуальных версий (3.4–3.6) используй только `vuejs.org`, а перевод — как подсказку по терминам.

## Официальная документация Vue

| Ресурс | Ссылка | Зачем |
|---|---|---|
| Документация Vue 3 | https://vuejs.org/ | Главный источник: Guide, API, Examples, Style Guide |
| API Reference | https://vuejs.org/api/ | Точные сигнатуры и опции |
| Playground | https://play.vuejs.org/ | Песочница с компилятором и выводом JS |
| Блог | https://blog.vuejs.org/ | Анонсы минорных релизов (3.3, 3.4, 3.5) |
| Исходники | https://github.com/vuejs/core | Код, issues, PR |
| CHANGELOG | https://github.com/vuejs/core/blob/main/CHANGELOG.md | Что именно изменилось в патче |
| CHANGELOG 3.6 (ветка minor) | https://github.com/vuejs/core/blob/minor/CHANGELOG.md | Vapor Mode, alien-signals, RC-фиксы |
| RFC | https://github.com/vuejs/rfcs | Обоснование решений (defineModel, Vapor, reactivity transform) |
| Style Guide | https://vuejs.org/style-guide/ | Официальные правила кода и именования |

## Экосистема

| Проект | Ссылка | Версия на 13.12.2026 |
|---|---|---|
| Vue Router | https://router.vuejs.org/ | 5.7.1 |
| Pinia | https://pinia.vuejs.org/ | 4.1.0 |
| Pinia Colada | https://pinia-colada.esm.is/ | 2.0.3 |
| Nuxt | https://nuxt.com/ | 4.7.1 |
| Nuxt UI | https://ui.nuxt.com/ | 4.13.2 |
| VueUse | https://vueuse.org/ | 15.1.0 |
| Vue Test Utils | https://test-utils.vuejs.org/ | 2.6.0 |
| Vue DevTools | https://devtools.vuejs.org/ | 9.0.0-rc |
| vue-i18n | https://vue-i18n.intlify.dev/ | 11.5.0 |
| TanStack Query (Vue) | https://tanstack.com/query/latest/docs/framework/vue/overview | 5.108.7 |
| Apollo для Vue | https://apollo.vuejs.org/ | 5.0 beta / Apollo 4.3 |
| VeeValidate | https://vee-validate.logaretm.com/v4/ | 4.15.1 |
| FormKit | https://formkit.com/ | 2.10.0 |
| XState | https://stately.ai/docs/xstate | 5.x |
| Nanostores | https://github.com/nanostores/nanostores | 1.x |
| VueUse Motion | https://motion.vueuse.org/ | 3.0.3 |
| GSAP | https://gsap.com/docs/v3/ | 3.15.1 |

## UI-библиотеки

| Библиотека | Ссылка | Подход |
|---|---|---|
| Reka UI | https://reka-ui.com/ | Headless-примитивы (бывший Radix Vue) |
| shadcn-vue | https://www.shadcn-vue.com/ | Copy-paste + Tailwind + Reka UI |
| Vuetify | https://vuetifyjs.com/ | Material Design 3 |
| PrimeVue | https://primevue.org/ | Компонентный кит + темы |
| Element Plus | https://element-plus.org/ | Корпоративный кит (Vue 3) |
| Naive UI | https://www.naiveui.com/ | TS-first, темизация |
| Tailwind CSS | https://tailwindcss.com/ | Утилитарный CSS (v4) |
| UnoCSS | https://unocss.dev/ | Атомарный движок |

## Сборка, тесты, качество кода

| Инструмент | Ссылка | Заметка |
|---|---|---|
| Vite | https://vite.dev/ | 8.x: Rolldown + Oxc |
| Rolldown | https://rolldown.rs/ | Бандлер Vite 8 |
| Реестр плагинов Vite | https://registry.vite.dev/ | Поиск плагинов Vite/Rolldown/Rollup |
| Vitest | https://vitest.dev/ | 5.x |
| VitePress | https://vitepress.dev/ | Документация/блоги |
| Histoire | https://histoire.dev/ | Каталог компонентов (1.0 beta) |
| Storybook | https://storybook.js.org/docs/get-started/frameworks/vue3-vite | 11.x |
| Playwright | https://playwright.dev/ | E2E |
| Cypress | https://www.cypress.io/ | E2E |
| MSW | https://mswjs.io/ | Мок API |
| ESLint | https://eslint.org/ | 10.x, только flat config |
| eslint-plugin-vue | https://eslint.vuejs.org/ | 10.x |
| TypeScript | https://www.typescriptlang.org/ | 7.x (Go-порт) |
| Oxc | https://oxc.rs/ | Компилятор/линтер на Rust |
| Vite PWA | https://vite-pwa-org.netlify.app/ | 2.0.0 |
| Tauri | https://v2.tauri.app/ | Десктоп на Rust |
| Capacitor | https://capacitorjs.com/ | Мобильные обёртки |
| Electron | https://www.electronjs.org/ | Десктоп на Chromium |

## Обучение и сообщество

- **Vue Mastery** — https://www.vuemastery.com/ — курсы, часть бесплатна.
- **Официальная сертификация** — https://certification.vuejs.org/ — экзамен Vue Certified Developer.
- **awesome-vue** — https://github.com/vuejs/awesome-vue — курируемый список библиотек.
- **Vue Land (Discord)** — https://chat.vuejs.org/ — основной чат сообщества.
- **Vue Forum** — https://forum.vuejs.org/ — вопросы (менее активен, чем Discord).
- **Nuxt Discord** — https://nuxt.com/discord — сервер экосистемы Nuxt.

## Как проверять версии и новости

Самый надёжный способ — npm registry и GitHub Releases, а не статьи в блогах.

```bash
# последняя стабильная версия
npm view vue version

# все теги (stable, rc, beta, legacy)
npm view vue dist-tags

# версии и даты релизов
npm view vue time --json
```

- npm registry напрямую: https://registry.npmjs.org/vue/latest
- Releases по RSS/Atom: `https://github.com/vuejs/core/releases.atom` (так же для `vuejs/router`, `vuejs/pinia`, `nuxt/nuxt`, `vitejs/vite`, `vitest-dev/vitest`).
- Раздел «Updates» у Nuxt: https://nuxt.com/updates — короткие сводки по каждому релизу.
- Блог Vite: https://vite.dev/blog — анонсы мажорных версий.

## Связанное

- [[Vue]] — карта базы знаний.
- [[История версий (Vue)]] — таймлайн релизов.
- [[Глоссарий (Vue)]] — термины.
