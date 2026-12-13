---
type: hub
tags:
  - vue/styling
  - vue/styling/ui-libs
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Component Libraries

В Vue нет одного «официального» UI-кита, зато есть четыре разные модели библиотек: готовые дизайн-системы, headless-примитивы, copy-paste компоненты и Tailwind-наборы. Выбор между ними важнее выбора конкретного пакета — от модели зависит, сколько стилей и свободы вы получите.

> [!info] Актуально на декабрь 2026: Vuetify 4.4.0, PrimeVue 5.0.6, Element Plus 2.14.9, Naive UI 2.45.3, Nuxt UI 4.13.2, Reka UI 2.12.0, shadcn-vue 2.9.0.

Схема: четыре модели библиотек и их представители — карта, по которой выбирают не пакет, а способ владения стилями.

```mermaid
mindmap
  root((Библиотеки компонентов Vue))
    Дизайн-система
      Vuetify
      PrimeVue
      Element Plus
      Naive UI
    Headless
      Reka UI
    Copy-paste
      shadcn-vue
    Tailwind-набор
      Nuxt UI
```

## Четыре модели

### 1. Дизайн-система «из коробки»

Готовые компоненты со своим визуальным языком и API темизации. Быстрый старт, много компонентов, предсказуемое поведение — ценой веса и узнаваемого «лица» библиотеки.

- **Vuetify** — Material Design 3, грид, утилиты, огромный набор компонентов.
- **PrimeVue** — дизайн-агностик: темы-пресеты (Aura, Material, Lara, Nora), 90+ компонентов.
- **Element Plus** — свой скупой стиль, популярен в китайской экосистеме, много admin-шаблонов.
- **Naive UI** — TS-first, темизация без CSS-файлов.

### 2. Headless-примитивы

Только поведение и доступность: фокус-трап, клавиатура, ARIA-атрибуты, `data-state`. Стилей нет вообще — их пишете вы.

- **Reka UI** (бывший Radix Vue) — де-факто база для остальных: на нём стоят shadcn-vue и Nuxt UI.

### 3. Copy-paste компоненты

Код компонента копируется в ваш репозиторий и становится вашим. Нет зависимости, нет версий, нет «обновился мажор — правь всё».

- **shadcn-vue** — Reka UI + Tailwind + CVA.

### 4. Tailwind-набор

Готовые компоненты, стилизованные утилитами и токенами, с темизацией через CSS-переменные.

- **Nuxt UI** — 125+ компонентов на Reka UI, Tailwind 4 и tailwind-variants; работает и в обычном Vue через Vite-плагин.

## Сравнение

| Библиотека | Модель | Стилизация | Вес | SSR | Лицензия |
|---|---|---|---|---|---|
| Vuetify 4 | дизайн-система | SASS + CSS-переменные, MD3-темы | высокий, нужен treeshaking | `ssr: true` + Nuxt-модуль | MIT |
| PrimeVue 5 | дизайн-система | design tokens, styled/unstyled, Tailwind | средний, импорт по компонентам | Nuxt-модуль | Community/Commercial |
| Element Plus 2 | дизайн-система | SCSS + CSS-переменные | средний, on-demand импорт | `@element-plus/nuxt` | MIT |
| Naive UI 2 | дизайн-система | JS-темы (`themeOverrides`), без CSS-файлов | низкий, tree-shaking из коробки | без официального модуля | MIT |
| Nuxt UI 4 | Tailwind-набор | Tailwind 4 + `app.config.ts` | средний, auto-import | first-party | MIT |
| shadcn-vue 2 | copy-paste | Tailwind + CVA | только то, что скопировали | да | MIT |
| Reka UI 2 | headless | ваша | минимальный (без CSS) | да, Nuxt-модуль | MIT |

## Критерии выбора

1. **Дизайн задан извне?** Нужен Material Design — Vuetify; нужен Ant/Element-подобный вид — Element Plus; дизайн свой — Nuxt UI, shadcn-vue или Reka UI.
2. **Tailwind в проекте?** Если да, PrimeVue, Vuetify и Element Plus будут спорить с утилитами (лечится CSS-слоями, но это работа). Nuxt UI и shadcn-vue — родные.
3. **Кто владеет кодом компонентов?** Copy-paste (shadcn-vue) — вы; дизайн-система — вендор; headless — вы, но пишете с нуля.
4. **Таблицы и формы.** DataTable у PrimeVue, `v-data-table` у Vuetify, `el-table`/`el-table-v2` у Element Plus, `n-data-table` у Naive UI, `UTable` (TanStack) у Nuxt UI.
5. **Доступность.** Проверяйте не по лозунгам, а по клавиатуре и скринридеру. Reka UI, PrimeVue и Vuetify заявляют WAI-ARIA; у copy-paste-решений a11y приходит из примитивов.
6. **i18n и RTL.** PrimeVue (`locale`, `rtl`), Vuetify (`v-locale-provider`), Nuxt UI (50+ локалей), Element Plus (`ElConfigProvider :locale`).
7. **Размер бандла.** Смотрите, есть ли импорт по компонентам и плагин авто-импорта: `unplugin-vue-components` + резолвер, `vite-plugin-vuetify`, `@element-plus/nuxt`.
8. **Лицензия.** С 2026 года это не формальность: PrimeVue 5 перешёл на двойное лицензирование (см. ниже).
9. **Bus factor.** У Naive UI и shadcn-vue — небольшие команды: риск, который надо принять осознанно.

## Лицензии

| Проект | Лицензия | Что это значит |
|---|---|---|
| Vuetify, Element Plus, Naive UI, Nuxt UI, Reka UI, shadcn-vue | MIT | свободно, включая коммерческое использование |
| PrimeVue 5 | PrimeUI Community / Commercial | Community бесплатна при выручке < $1M, < 5 разработчиков, < 10 сотрудников и < $3M венчурных инвестиций; остальным — коммерческая |

> [!warning] PrimeVue 5 — первый релиз под брендом PrimeUI. Компоненты Chart и Editor переведены в платный PrimeUI PRO, в v5 они помечены deprecated. Если вы выбираете библиотеку на годы, считайте лицензионный риск.

## Что брать под задачу

| Ситуация | Выбор |
|---|---|
| Корпоративная админка, дизайн = Material | Vuetify |
| Админка, нужны готовые шаблоны и таблицы, Tailwind не обязателен | Element Plus или PrimeVue |
| Свой дизайн, Tailwind уже есть, нужны готовые компоненты | Nuxt UI |
| Свой дизайн, компоненты должны жить в репозитории | shadcn-vue |
| Строите дизайн-систему на много команд | Reka UI + свои токены |
| Строгий TypeScript и минимум CSS-файлов | Naive UI |
| Нужен один сложный компонент (Dialog, Combobox), остальное своё | Reka UI |

## Как выглядит подключение

```ts
// дизайн-система: плагин + глобальный CSS
app.use(createVuetify())

// headless: импорт частей и своя разметка
import { DialogRoot, DialogTrigger } from 'reka-ui'

// copy-paste: компонент уже лежит в вашем репозитории
import { Button } from '@/components/ui/button'

// Tailwind-набор: auto-import через Vite-плагин
import ui from '@nuxt/ui/vite'
```

## Сосуществование с утилитами

Современные дизайн-системы перестали воевать с Tailwind:

- Vuetify 4 разложил стили по CSS-слоям — утилиты и кастомный CSS выигрывают без `!important`.
- PrimeVue отдаёт `tailwindcss-primeui` (утилиты из токенов темы) и режим unstyled + pass-through для полной стилизации утилитами.
- Element Plus и Naive UI живут через CSS-переменные, конфликты возможны только на уровне глобального reset.

Если библиотека нужна точечно, всегда можно взять её компонент и не тащить весь кит: импорт по компонентам плюс `unplugin-vue-components` с резолвером — стандартный приём, см. [[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]].

## Карта раздела

[[MOC 06 Styling & UI]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

## Связанное

- [[shadcn-vue]]
- [[Nuxt UI (Tailwind-based)]]
- [[Reka UI (formerly Radix Vue)]]
- [[PrimeVue]]
- [[Vuetify]]
- [[Element Plus & Naive UI]]
