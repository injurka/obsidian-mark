---
type: internal
tags:
  - vue/internals
  - vue/internals/ecosystem
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]]"
---

# Архитектура плагинов сборки и Unplugin

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]].
> Версия исходников · [Vue 3.5.47 · index.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/index.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

## 1. Концепция и Архитектура (Mental Model)
- `.vue` обрабатывается мульти-запросной схемой: плагин перехватывает файл и порождает виртуальные под-модули (`?vue&type=style` и т.п.), а `SFCDescriptor` кэшируется в `Map` — иначе один файл парсился бы 3–4 раза.
- Конвейер: `compiler.parse(code)` → `SFCDescriptor` → `compileScript(descriptor, { id })` → `compileTemplate({ source, id })` → склейка JS-модуля + `map` для source maps.
- Unplugin даёт единый `transform`/`resolveId` и компилируется в нативные плагины Vite/Rollup/Webpack/esbuild/Rspack (`apply: 'webpack'` → loader).
- HMR: плагин инжектит `import.meta.hot.accept`, перегенерируется только render-функция, `setup()` сохраняет стейт; привязка по `data-v-hash`.
- Scoped CSS: один и тот же `data-v-xxxx` id должен попасть и в AST шаблона, и в `compileStyle`, иначе селекторы PostCSS не совпадут с разметкой.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    SFC["App.vue"] --> UnpluginAPI["Unplugin Plugin\n(transform hook)"]
    UnpluginAPI --> VitePlugin["Vite Plugin"]
    UnpluginAPI --> WebpackPlugin["Webpack Plugin"]
    UnpluginAPI --> RspackPlugin["Rspack Plugin"]

    VitePlugin --> ViteP["Vite Pipeline"]
    WebpackPlugin --> WebpackP["Webpack Pipeline"]

    ViteP --> SFC_Compiler["@vue/compiler-sfc"]
    WebpackP --> SFC_Compiler

    SFC_Compiler --> Script["transformScript()"]
    SFC_Compiler --> Template["transformTemplate()"]
    SFC_Compiler --> Style["transformStyle()"]

    Script --> JS["Render Function + Setup"]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/index.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/index.ts) (API компилятора SFC: `parse`, `compileScript`, `compileTemplate`)
- `vitejs/vite-plugin-vue/src/index.ts` (Реализация плагина Vite для Vue)
- `unjs/unplugin/src/index.ts` (Ядро абстракции Unplugin)
- Канон: [[Vue Router 5]] — пользовательская семантика и примеры.

## 4. Разбор реализации (Code Deep Dive)
Сборка `.vue` файла проходит через мульти-запросную архитектуру. Плагин перехватывает `.vue` файл и генерирует виртуальные под-импорты (Virtual Modules) для скриптов, шаблонов и стилей.

```typescript
// Концепт работы vite-plugin-vue (на базе unplugin-подобных хуков)
export function vuePlugin(): Plugin {
  return {
    name: 'vite:vue',

    // Хук трансформации: вызывается сборщиком для каждого файла
    async transform(code: string, id: string) {
      if (!id.endsWith('.vue')) return null

      // 1. Парсинг SFC
      const { descriptor } = compiler.parse(code)

      // 2. Компиляция <script setup>
      const script = compiler.compileScript(descriptor, { id })

      // 3. Компиляция <template> в render функцию
      const template = compiler.compileTemplate({
        source: descriptor.template!.content,
        id,
        // ...
      })

      // 4. Сборка итогового JS модуля
      let output = script.content + '\n'
      output += template.code + '\n'
      output += `_sfc_main.render = render\n`
      output += `export default _sfc_main`

      // Возвращаем трансформированный код и Source Maps сборщику
      return {
        code: output,
        map: script.map // Важно для отладки
      }
    }
  }
}
```
Unplugin унифицирует этот интерфейс. Разработчик пишет объект с методами `transform` и `resolveId`, а Unplugin проксирует их в `apply: 'webpack'` (loader) или `transform` в Vite.

## 5. Оптимизации и Edge Cases (Подводные камни)
- **HMR (Hot Module Replacement):** Самая сложная часть плагина. При изменении `<template>`, плагин должен обновить только render-функцию, не перезапуская стейт компонента (`setup()`). `@vue/compiler-sfc` генерирует HMR-код, который привязывается к уникальному ID компонента (`data-v-hash`). Плагин инжектит код `import.meta.hot.accept` для обработки перерисовки.
- **Кэширование AST (Descriptor Cache):** Так как каждый блок (`<script>`, `<template>`, `<style>`) может обрабатываться сборщиком как отдельный виртуальный модуль (с добавлением query параметров `?vue&type=style`), плагин кэширует AST (`SFCDescriptor`) в памяти (через `Map`). Иначе парсинг одного файла происходил бы 3-4 раза.
- **CSS Scope (Scoped CSS):** Для реализации `<style scoped>`, компилятор SFC модифицирует AST шаблона, добавляя дата-атрибуты (`data-v-xxxx`) ко всем HTML-тегам. Плагин должен гарантировать, что этот же ID передается в `compileStyle`, чтобы PostCSS плагин добавил этот же атрибут в селекторы CSS.
