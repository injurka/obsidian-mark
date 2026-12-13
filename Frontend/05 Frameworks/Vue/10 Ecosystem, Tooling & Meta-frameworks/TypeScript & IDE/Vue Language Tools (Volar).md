---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/typescript
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Vue Language Tools (Volar)

Vue Language Tools — это языковой сервер для SFC (бывший проект **Volar**), TS-плагин к `tsserver` и CLI `vue-tsc`. Один и тот же `language-core` разбирает `.vue` на виртуальные TypeScript-документы, поэтому IDE, `vue-tsc` и редактор в WebStorm видят один и тот же тип компонента.

> [!info] Актуально на декабрь 2026: `@vue/language-server` / `vue-tsc` 3.4.1 (stable), language-tools **v4 — alpha**. Расширение VS Code: **Vue - Official** (`Vue.volar`).

Схема: путь от редактора к SFC — сервер строит виртуальные документы и возвращает диагностику в координаты исходного файла.

```mermaid
flowchart TD
  IDE["VS Code, WebStorm, Neovim"] --> EXT["Vue - Official или vue_ls"]
  EXT --> LS["@vue/language-server"]
  LS --> CORE["language-core: разбор SFC"]
  CORE --> V1["виртуальный TS-модуль: script setup"]
  CORE --> V2["виртуальное TSX: шаблон"]
  CORE --> V3["CSS-документ: style"]
  V1 --> TS["tsserver и @vue/typescript-plugin"]
  V2 --> TS
  TS --> DIAG["диагностика, подсказки, переходы"]
  DIAG --> MAP["маппинг координат назад в .vue"]
  MAP --> IDE
  TSC["vue-tsc: тот же language-core"] --> CORE
```

## Из чего состоит

| Компонент | Что делает |
|---|---|
| Language server (`@vue/language-server`) | Разбирает SFC, отдаёт диагностику, автодополнение, переходы |
| TS plugin (`@vue/typescript-plugin`) | Учит `tsserver` понимать `.vue`: типы компонентов, `defineProps`, слоты |
| `vue-tsc` | CLI-обёртка над `tsc`: проверка всего проекта и генерация `.d.ts` |
| Расширение «Vue - Official» | UI для VS Code: подсветка, inlay hints, команды сервера |

Vetur (Vue 2) мёртв: если он установлен, в Vue 3-проекте его надо отключить, иначе конфликт подсветки и форматирования.

## Virtual files: как SFC становится TypeScript

`.vue` для компилятора не существует, поэтому сервер строит виртуальные документы:

```text
App.vue
├─ script  → TS-модуль (script setup + макросы развёрнуты)
├─ template → TSX-подобное выражение с проверкой типов из script
└─ style   → CSS-язык (типы не проверяются)
```

Диагностика из виртуальных документов маппится назад в исходные координаты `.vue` — поэтому ошибка в шаблоне показывается на строке шаблона, а не «где-то в сгенерированном коде».

## Takeover mode

Обычный `tsserver` из VS Code не знает про `.vue`: импорт `import Card from './Card.vue'` в `.ts` получает `any`, ломаются go-to-definition и рефакторинги. **Takeover mode** — расширение забирает поддержку TypeScript на себя целиком (встроенное расширение TypeScript отключает свои фичи), и тогда `.ts`, `.vue` и `.d.ts` обслуживает один сервер.

- В современных версиях takeover обычно **не нужен**: работает hybrid-режим, где плагин подмешивается к штатному TS-серверу.
- Включать стоит, если: старый VS Code, странные ошибки типов между `.ts` и `.vue`, несколько воркспейсов в одном окне.
- Как включать: в палитре команд — переключение режима интеграции TypeScript, либо отключить встроенную поддержку TS для воркспейса.

## TS plugin в любом редакторе

Плагин подключается к `tsconfig.json` и работает везде, где есть TypeScript (VS Code, Neovim, Emacs, `tsserver` напрямую):

```json
{
  "compilerOptions": {
    "plugins": [{ "name": "@vue/typescript-plugin", "languages": ["vue"] }]
  }
}
```

```bash
npm i -D @vue/typescript-plugin @vue/language-server
```

## Настройка редакторов

**VS Code** — расширение + настройки воркспейса:

```json
// .vscode/settings.json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,
  "vue.server.hybridMode": "auto"
}
```

`typescript.enablePromptUseWorkspaceTsdk` заставляет взять TS из проекта, а не версию редактора — иначе поведение типов расходится с CI.

**WebStorm** — поддержка Vue и Vue Language Server встроена с 2023.2: `Settings → Languages & Frameworks → TypeScript → Vue`, там выбирается интеграция с Volar (по умолчанию для TS 5.0+).

**Neovim** — `vue_ls` в `nvim-lspconfig` (бывший `volar`) плюс `ts_ls`/`vtsls` с тем же TS-плагином:

```lua
vim.lsp.config('vue_ls', {
  cmd = { 'vue-language-server', '--stdio' },
  filetypes = { 'vue' },
  init_options = { typescript = { tsdk = 'node_modules/typescript/lib' } },
})
vim.lsp.enable('vue_ls')
```

## Что поддерживается в SFC

- `<script setup>`: макросы (`defineProps`, `defineEmits`, `defineSlots`, `defineModel`, `defineOptions`, `defineExpose`), top-level `await`.
- Generic-компоненты: `generic="T extends ..."`, вывод типов в шаблоне, директива `@vue-generic` для явной подстановки.
- Шаблон: проверка выражений, типов props/emit/слота, `v-for` с выводом элемента, `v-model` c `defineModel<T>()`.
- Автодополнение компонентов и пропсов, в том числе из `components.d.ts`, который генерирует `unplugin-vue-components`.

## Производительность

| Симптом | Причина | Что делать |
|---|---|---|
| Медленный старт, «Checking…» минутами | один tsconfig на весь монорепо | project references, узкий `include` |
| Сотни ошибок в `node_modules` | `skipLibCheck: false` | включить `skipLibCheck` |
| Секунды на каждый ввод | `strict` + огромные union-типы в шаблонах | вынести типы, разбить компонент |
| Расхождение с CI | TS-версия редактора ≠ версии проекта | `typescript.tsdk` на `node_modules` |

После правок `tsconfig` или `dts`-файлов — перезапуск языкового сервера из палитры команд, иначе кеш врёт.

## Диагностика

1. `Output → Vue Language Server` — ошибки парсинга SFC и падения плагина.
2. `"vue.trace.server": "verbose"` — лог запросов к TS-серверу (включать на время).
3. Сверка с CLI: если IDE молчит, а `vue-tsc --noEmit` падает — проблема в настройках редактора, не в коде.
4. Если типы компонента `any` в `.ts` — почти всегда не подключён TS-плагин или включён не тот TS.

## v4 alpha

Ветка 4.0 доступна как **alpha** и не предназначена для продакшена: ломается API, настройки и совместимость со старыми версиями TS. В базе фиксируем только статус — конкретный состав изменений смотри в release notes `vuejs/language-tools` перед обновлением. Практическое правило: на 3.4.1 сидим, пока v4 не выйдет в stable.

## Связанное

[[TypeScript with Vue]]
[[vue-tsc (Type Checking)]]
[[Generic Components]]
[[ESLint (eslint-plugin-vue) & Prettier]]
[[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]]
