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

# Reka UI (formerly Radix Vue)

Reka UI — headless-примитивы для Vue: диалоги, поповеры, меню, табы, комбобоксы и ещё несколько десятков компонентов без единой строчки стилей. Библиотека отвечает за поведение и доступность (WAI-ARIA), внешний вид целиком на вас. До ребрендинга в 2024 году называлась Radix Vue.

> [!info] Актуально на декабрь 2026: Reka UI 2.12.0. Миграция с `radix-vue` — переименование импортов и переменных, публичный API стабилен.

## Что даёт и чего не даёт

| Даёт | Не даёт |
|---|---|
| ARIA-роли, `aria-*`, связи `aria-labelledby` / `aria-describedby` | CSS и классы |
| Управление фокусом, focus trap в модалках | готовых тем и дизайн-токенов |
| Клавиатурную навигацию, закрытие по `Escape` | layout-компонентов |
| `data-state`, `data-side`, `data-disabled` для стилизации | адаптива и брейкпоинтов |
| Контролируемое и неконтролируемое состояние | иконок, шрифтов, утилит |

Стили, включая функциональные (например, затемнение под модалкой), — ваша ответственность. Reka не «накрывает» вьюпорт оверлеем, пока вы сами этого не напишете.

## Установка

```bash
bun add reka-ui
```

```ts
// Nuxt
export default defineNuxtConfig({
  modules: ['reka-ui/nuxt'],
})
```

Компоненты импортируются поимённо и нормально работают с tree-shaking:

```ts
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'reka-ui'
```

## Анатомия компонента

Каждый составной компонент разложен на части: для Dialog это `Root` → `Trigger` / `Portal` → `Overlay` + `Content` → `Title`, `Description`, `Close`. Любую часть можно переставить или заменить, не форкая библиотеку.

## `asChild` и `as`

По умолчанию `Trigger` рендерит `<button>`. Если нужен свой элемент, есть два пропса:

```vue
<!-- ❌ обёртка ломает семантику: внутри ссылки оказывается кнопка -->
<DialogTrigger>
  <RouterLink to="/edit">Редактировать</RouterLink>
</DialogTrigger>

<!-- ✅ asChild: пропсы и обработчики уходят на дочерний элемент -->
<DialogTrigger as-child>
  <RouterLink to="/edit">Редактировать</RouterLink>
</DialogTrigger>

<!-- ✅ as: сменить тег, сохранив поведение -->
<DialogTrigger as="a" href="/edit">Редактировать</DialogTrigger>
```

`asChild` реализован через `Primitive`: он не создаёт свой DOM-узел, а мержит пропсы, обработчики и ARIA-атрибуты в единственного ребёнка. Именно этот приём использует shadcn-vue в кнопке — см. [[shadcn-vue]].

## Controlled / uncontrolled

| Режим | Как | Когда |
|---|---|---|
| Неконтролируемый | `<DialogRoot default-open>` | состояние нужно только компоненту |
| Контролируемый | `<DialogRoot v-model:open="open">` | состояние в родителе, стор или роутере |

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DialogRoot, DialogTrigger, DialogContent } from 'reka-ui'

const open = ref(false)

// закрыть можно и из кода: важно для онбордингов и «показать один раз»
function close() {
  open.value = false
}
</script>
```

При обёртке примитива в свой компонент пропсы и события пробрасываются одним вызовом:

```ts
import { useForwardPropsEmits } from 'reka-ui'
import type { DialogRootProps, DialogRootEmits } from 'reka-ui'

const props = defineProps<DialogRootProps>()
const emits = defineEmits<DialogRootEmits>()
const forwarded = useForwardPropsEmits(props, emits)
```

```vue
<template>
  <DialogRoot v-bind="forwarded">
    <slot />
  </DialogRoot>
</template>
```

## Доступность

- `DialogContent` в модальном режиме (`modal` по умолчанию `true`) запирает фокус и делает остальную страницу `inert` для скринридеров.
- `DialogTitle` и `DialogDescription` обязательны для корректного объявления. Если визуально заголовок не нужен — оберните его в `VisuallyHidden`.
- `Escape` закрывает, клик по оверлею закрывает, возврат фокуса на триггер после закрытия — всё включено.
- Для меню, табов и аккордеонов работает полная клавиатурная модель: стрелки, `Home`/`End`, `Enter`/`Space`.
- Состояние всегда отражено в `data-state` — им же пользуются скринридеры и ваши CSS-селекторы.

Схема: что Reka UI отдаёт готовым, чего не даёт и как поверх headless-примитива появляются стили.

```mermaid
flowchart TD
  REKA["Reka UI: части компонента"] --> BEH["Поведение и доступность"]
  REKA --> NONE["Нет CSS и брейкпоинтов"]
  BEH --> A11Y["ARIA, focus trap, клавиатура"]
  BEH --> DATA["data-state, data-side"]
  DATA --> CSS["Ваш CSS или Tailwind по data-атрибутам"]
  NONE --> CSS
  CSS --> SCOPE{"Узел телепортирован в body?"}
  SCOPE -->|"нет"| S1["scoped-стили или class"]
  SCOPE -->|"да"| S2["глобальный style или :global()"]
  S1 --> DONE["Компонент с вашим видом"]
  S2 --> DONE
```

## Стилизация

Класс, переданный части, попадает на её DOM-элемент:

```vue
<AccordionItem
  class="rounded-xl border data-[state=open]:border-b-2"
  value="item-1"
>
  ...
</AccordionItem>
```

```css
/* то же самое без Tailwind */
.AccordionItem[data-state='open'] {
  border-bottom-width: 2px;
}
```

Частые data-атрибуты: `data-state` (`open`/`closed`/`checked`/`unchecked`), `data-disabled`, `data-side` и `data-align` у позиционируемых поповеров, `data-highlighted` у пунктов меню.

> [!warning] Телепортированный контент. `DialogPortal`, `PopoverPortal` и подобные уносят DOM в `body`, поэтому `<style scoped>` может не достать до узлов. Для таких частей используйте Tailwind-классы, глобальный блок `<style>` или `:global()`.

## Миграция с radix-vue

| Было (`radix-vue`) | Стало (`reka-ui`) |
|---|---|
| `import { DialogRoot } from 'radix-vue'` | `from 'reka-ui'` |
| `--radix-accordion-content-height` | `--reka-accordion-content-height` |
| `[data-radix-collection-item]` | `[data-reka-collection-item]` |
| `<CheckboxRoot v-model:checked="v">` | `<CheckboxRoot v-model="v">` |
| `<DropdownMenuCheckboxItem v-model:checked>` | `v-model` |
| `ComboboxRoot :filter-function` | убран, фильтрация настраивается иначе |
| `ComboboxRoot v-model:search-term` | `v-model` на `ComboboxInput` |
| `forceMount` игнорировал состояние | рендерит всегда, видимость — на вас |
| `'radix-vue/nuxt'` | `'reka-ui/nuxt'` |

Порядок миграции: заменить пакет, прогнать глобальный поиск по `radix`, поправить CSS-переменные и `data-` атрибуты, затем пройтись по Combobox и `forceMount` — это единственные места с изменением поведения.

## Пример: Dialog

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from 'reka-ui'

const open = ref(false)

function remove() {
  // бизнес-логика удаления
  open.value = false
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger class="rounded-lg bg-red-600 px-4 py-2 text-white">
      Удалить проект
    </DialogTrigger>

    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-40 bg-black/50 data-[state=open]:animate-[fade-in_150ms_ease]"
      />

      <DialogContent
        class="fixed left-1/2 top-1/2 z-50 w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-5 shadow-xl data-[state=open]:animate-[pop-in_180ms_ease] dark:bg-neutral-900"
      >
        <DialogTitle class="text-lg font-semibold">Удалить проект?</DialogTitle>

        <DialogDescription class="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Действие необратимо: задачи и файлы будут удалены без возможности восстановления.
        </DialogDescription>

        <div class="mt-5 flex justify-end gap-2">
          <DialogClose class="rounded-lg px-4 py-2 text-sm">Отмена</DialogClose>
          <DialogClose
            class="rounded-lg bg-red-600 px-4 py-2 text-sm text-white"
            @click="remove"
          >
            Удалить
          </DialogClose>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
/* keyframes глобальные: телепортированный контент живёт вне scoped-скоупа */
@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes pop-in {
  from { opacity: 0; translate: 0 8px; }
  to { opacity: 1; translate: 0 0; }
}

@media (prefers-reduced-motion: reduce) {
  [data-state='open'] {
    animation: none !important;
  }
}
</style>
```

## Подводные камни

- `unmountOnHide` по умолчанию `true`: контент размонтируется при закрытии, и анимация ухода не проиграется. Оставьте `false` и управляйте видимостью через `data-state`.
- Контролируемое состояние требует обработки `update:open`, иначе диалог «залипнет».
- `DialogContent` без `DialogTitle` — ошибка доступности; для иконочных модалок используйте `VisuallyHidden`.
- Не стилизуйте через `:deep()` без понимания, куда ушёл узел: у телепортированных элементов нет scoped-атрибута родителя.

## Связанное

- [[shadcn-vue]]
- [[Nuxt UI (Tailwind-based)]]
- [[Accessibility (a11y) & vue-a11y]]
- [[Component Libraries]]
- [[CSS Features (Scoped, Modules, :deep, :slotted)]]
