---
type: hub
tags:
  - vue/core
  - vue/core/macros
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Макросы `<script setup>`

Макросы — это не функции из API, а инструкции компилятору SFC. Их не нужно импортировать: `@vue/compiler-sfc` распознаёт вызов по имени, извлекает типы и генерирует соответствующие пропсы, эмиты и `setup()`. В рантайме большинства макросов не существует вовсе.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc (Vapor Mode).

## Список

| Макрос | С версии | Назначение |
|---|---|---|
| `defineProps` | 3.2 | Объявление входных параметров |
| `defineEmits` | 3.2 | Объявление событий компонента |
| `defineExpose` | 3.2 | Публичный API для `template ref` |
| `defineOptions` | 3.3 | Опции компонента без второго `<script>` |
| `defineSlots` | 3.3 | Типизация слотов |
| `defineModel` | 3.4 (stable) | Двусторонняя привязка `v-model` |
| `withDefaults` | 3.2 | Дефолты для type-only `defineProps` |

Схема: какой макрос брать под конкретный контракт компонента и какие формы записи у него есть.

```mermaid
flowchart LR
    Q{"Что объявляем?"}
    Q -->|"входные данные"| P["defineProps: runtime-объект или type-only"]
    Q -->|"дефолты к type-only props"| W["withDefaults"]
    Q -->|"события наружу"| E["defineEmits: массив имён или валидаторы"]
    Q -->|"двусторонняя привязка"| M["defineModel: modelValue и update-события"]
    Q -->|"публичный API по ref"| X["defineExpose"]
    Q -->|"контракт слотов"| S["defineSlots: имена и slot props"]
    Q -->|"name, inheritAttrs, кастомные"| O["defineOptions"]
```

## Дети раздела

- [[defineProps (Destructure & Defaults)]] — runtime-объявление и type-only, `withDefaults`, реактивный деструктуринг (стабилен с 3.5).
- [[defineEmits]] — типизированные эмиты, валидаторы, связь с `v-on` у родителя.
- [[defineExpose]] — что именно видит родитель через `ref` на компонент.
- [[defineOptions]] — `name`, `inheritAttrs`, `components` без отдельного `<script>`.
- [[defineModel]] — `v-model` на компоненте, именованные модели, модификаторы.
- [[defineSlots]] — контракт слотов: имена, обязательность, slot props, generic-слоты.

## Правила

1. **Только в `<script setup>`.** В обычном `setup()` макросы недоступны — там используются опции `props`, `emits` и `expose` из контекста.
2. **Только верхний уровень.** `defineProps` внутри `if` или функции не скомпилируется.
3. **Без импорта.** `import { defineProps } from 'vue'` — ошибка; импорт не нужен и не должен использоваться.
4. **Не передавать как значение.** Макрос — синтаксическая конструкция: `const p = defineProps; p()` не сработает.
5. **Один вызов на макрос.** Два `defineProps` в одном файле — ошибка компиляции.

```vue
<!-- Вариант 1: type-only — компилятор извлекает типы -->
<script setup lang="ts">
const props = defineProps<{ title: string; count?: number }>()
</script>
```

```vue
<!-- Вариант 2: runtime — нужна валидация и дефолты без TS -->
<script setup lang="ts">
const props = defineProps({
  title: { type: String, required: true },
  count: { type: Number, default: 0 },
})
</script>
```

## Макросы и типы

`defineProps`, `defineEmits` и `defineSlots` работают в двух режимах:

- **type-only** — аргумент-тип, из него генерируется runtime-описание через AST;
- **runtime** — объект/массив опций, типы выводятся из него.

Смешивать нельзя: либо тип, либо объект. Для дефолтов в type-only режиме используется `withDefaults` (в 3.5+ дефолты можно писать прямо в деструктуризации props).

## Чего макросы не делают

- Не валидируют типы в рантайме: type-only `defineProps<{ count: number }>` не проверяет, что родитель передал число.
- Не создают реактивность: `defineProps` возвращает прокси, но деструктурированные поля — обычные значения (до 3.5 / без `toRef`).
- Не заменяют `emits`-валидацию: и type-only, и runtime формы лишь описывают контракт, проверка значений — на вас.

## Связанное

[[script setup]] · [[SFC]] · [[TypeScript with Vue]] · [[Generic Components]] · [[Props & One-Way Data Flow]]
