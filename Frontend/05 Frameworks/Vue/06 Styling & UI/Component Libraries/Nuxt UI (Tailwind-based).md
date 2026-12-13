---
type: note
tags:
  - vue/styling
  - vue/styling/ui-libs
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Nuxt UI (Tailwind-based)

Nuxt UI — набор из 125+ доступных компонентов на Reka UI, Tailwind CSS и tailwind-variants. С версии 4 бывший Nuxt UI Pro вошёл в основной пакет: всё бесплатно, MIT, и работает не только в Nuxt, но и в обычном Vue-приложении через Vite-плагин.

> [!info] Актуально на декабрь 2026: `@nuxt/ui` 4.13.2, Nuxt 4.7.1, Tailwind CSS 4.3.5, Reka UI 2.12.0.

## Установка

### Nuxt

```bash
npx nuxt module add ui
```

Модуль сам добавляет `@import "@nuxt/ui"` в CSS, регистрирует компоненты и композаблы, подключает иконки и color mode.

### Обычное Vue-приложение (Vite)

```bash
bun add @nuxt/ui tailwindcss
```

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'

export default defineConfig({
  plugins: [vue(), ui()],
})
```

```css
/* src/assets/main.css */
@import "tailwindcss";
@import "@nuxt/ui";
```

```vue
<!-- App.vue: UApp обязателен — он держит провайдеры тостов, тултипов и локали -->
<template>
  <UApp>
    <RouterView />
  </UApp>
</template>
```

Без `<UApp>` компоненты отрисуются, но `useToast()`, тултипы и локаль работать не будут.

## Что внутри

| Категория | Компоненты (примеры) |
|---|---|
| Каркас | `UApp`, `UContainer`, `UCard`, `UPage`, `UPageHeader`, `UDashboardPanel` |
| Навигация | `UHeader`, `UNavigationMenu`, `UBreadcrumb`, `UTabs`, `UStepper`, `UPagination` |
| Формы | `UForm`, `UFormField`, `UInput`, `USelect`, `UCheckbox`, `URadioGroup`, `USwitch`, `UFileUpload` |
| Данные | `UTable` (TanStack Table), `UCalendar`, `UAvatar`, `UUser`, `UChart` |
| Оверлеи | `UModal`, `USlideover`, `UDrawer`, `UPopover`, `UTooltip`, `UCommandPalette` |
| Обратная связь | `UAlert`, `UProgress`, `USkeleton`, `UBadge`, `UChip`, `UToast` |
| AI/Chat | `UChatMessages`, `UChatMessage`, `UChatPrompt`, `UChatPalette` |
| Типографика | `ProseH1`, `ProseP`, `ProseCode`, `ProseCallout`, `ProseTable` |

Компоненты из блока AI/Chat и `UDashboard*`, `UPage*` — это бывшие Pro-компоненты, теперь часть MIT-пакета.

Схема: как Tailwind-токены, конфиг и Reka-примитивы складываются в компоненты Nuxt UI и их слоты.

```mermaid
flowchart TD
  ENTRY{"Nuxt или обычный Vue?"} -->|"Nuxt"| MOD["модуль @nuxt/ui: auto-import и CSS"]
  ENTRY -->|"Vue + Vite"| VIT["плагин @nuxt/ui/vite плюс импорт CSS"]
  MOD --> TW["Tailwind CSS 4: @import tailwindcss"]
  VIT --> TW
  TW --> NUI["@import @nuxt/ui: токены и утилиты"]
  CFG["app.config.ts: primary, neutral, error"] --> NUI
  NUI --> VARS["--ui-primary, --ui-bg, --ui-text"]
  VARS --> CMP["UButton, UCard, UTable, UModal"]
  CMP --> SLOT["Стилизация: :ui, ui.button.slots, class"]
  SLOT --> DONE["Свой вид без форка компонента"]
```

## Темизация

Два уровня: цвета в `app.config.ts` и CSS-переменные для размеров и поверхностей.

```ts
// app.config.ts (в Nuxt — корень проекта, в Vue — тот же файл, его читает Vite-плагин)
export default defineAppConfig({
  ui: {
    colors: {
      primary: 'indigo',
      neutral: 'slate',
      error: 'red',
    },
  },
})
```

```css
/* точечная подстройка токенов */
:root {
  --ui-radius: 0.375rem;
  --ui-container: 80rem;
}
```

Цвета `primary`/`neutral` — имена палитр Tailwind; Nuxt UI генерирует из них `--ui-primary`, `--ui-bg`, `--ui-text`, `--ui-border` и использует их во всех компонентах. Переопределять цвета вручную через CSS-переменные не нужно — меняйте имя палитры в конфиге.

Точечная стилизация компонента — через слоты, без форка:

```vue
<template>
  <UButton
    :ui="{ base: 'rounded-full px-6', label: 'tracking-wide' }"
    color="primary"
    variant="solid"
  >
    Купить
  </UButton>
</template>
```

Глобально то же самое задаётся в `app.config.ts` по имени компонента:

```ts
export default defineAppConfig({
  ui: {
    button: {
      slots: {
        base: 'rounded-full font-semibold',
      },
    },
  },
})
```

## Tailwind 4

- Конфига `tailwind.config.js` нет: тема живёт в CSS, `@import "@nuxt/ui"` подтягивает и Tailwind, и токены Nuxt UI.
- Свои токены добавляются обычным `@theme` — они сосуществуют с токенами библиотеки.
- Утилиты классов работают как везде, включая `data-[state=open]:` для Reka-примитивов.
- Проверка классов на соответствие теме — через ESLint-конфиг, который поставляет Nuxt UI.

## Auto-import

- Компоненты: `UButton`, `UModal` и остальные доступны без импортов — их регистрирует модуль (Nuxt) или Vite-плагин (Vue).
- Композаблы: `useToast()`, `useOverlay()`, `defineShortcuts()`, `useScrollShadow()`, `useTour()`.
- Локали: `defineLocale()`, `extendLocale()`.
- Иконки: `UIcon` + Iconify (200 000+ иконок), имя передаётся строкой `i-lucide-search`.

```ts
const toast = useToast()

function notify() {
  toast.add({ title: 'Сохранено', color: 'success', icon: 'i-lucide-check' })
}
```

## Формы

`UForm` принимает любую Standard Schema: Zod, Valibot, Yup, Joi, Superstruct. Валидация выполняется до отправки, ошибки раскладываются по `UFormField` автоматически.

```vue
<script setup lang="ts">
import { reactive } from 'vue'
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

const schema = z.object({
  email: z.string().email('Некорректный email'),
  password: z.string().min(8, 'Минимум 8 символов'),
})

const state = reactive({ email: '', password: '' })

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema>>) {
  await api.login(event.data)
}
</script>

<template>
  <UForm :schema="schema" :state="state" class="space-y-4" @submit="onSubmit">
    <UFormField label="Email" name="email">
      <UInput v-model="state.email" type="email" class="w-full" />
    </UFormField>

    <UFormField label="Пароль" name="password">
      <UInput v-model="state.password" type="password" class="w-full" />
    </UFormField>

    <UButton type="submit">Войти</UButton>
  </UForm>
</template>
```

## SSR

SSR поддерживается first-party: компоненты не обращаются к `window` при рендере, color mode вставляется скриптом до гидратации (без мигания темы), `<UApp>` рендерит контейнеры для порталов. Отдельный гид по SSR у библиотеки есть — он сводится к трём пунктам: `UApp` в корне, color mode через модуль, никаких обращений к `document` в `setup()`.

## i18n и RTL

- 50+ локалей из коробки; локаль задаётся на `UApp` или через модуль i18n.
- `defineLocale()` — своя локаль целиком, `extendLocale()` — дополнить существующую (например, своими строками для `UModal`).
- RTL: направление наследуется от `<html dir="rtl">`, компоненты используют логические CSS-свойства.
- См. [[Internationalization (vue-i18n)]] для приложения в целом.

## Ограничения

- Только Tailwind: если в проекте CSS-модули или SASS-архитектура, интегрировать будет больно.
- Нет Material/Ant-дизайна: внешний вид «свой», универсальный.
- Кастомизация — через слоты и варианты, а не через произвольные пропсы; глубокая переделка компонента означает форк.
- Версии жёстко связаны с Tailwind 4 и Reka UI: обновление мажора библиотеки требует обновления обоих.
- Экосистема и документация ориентированы на Nuxt: в чистом Vue часть примеров приходится адаптировать.

## Связанное

- [[Tailwind CSS & UnoCSS]]
- [[Reka UI (formerly Radix Vue)]]
- [[Component Libraries]]
- [[shadcn-vue]]
- [[Nuxt 4 & 5]]
