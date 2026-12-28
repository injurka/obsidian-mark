---
type: internal
tags:
  - vue/internals
  - vue/internals/sfc
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[SFC]]"
---

# CSS Modules (`<style module>`)

> Версия исходников · [Vue 3.5.47 · compileStyle.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileStyle.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[SFC]].
> Здесь — устройство `@vue/compiler-sfc` и ссылки на исходники.

## 1. Концепция и Архитектура (Mental Model)

- **Определение:** `compileStyle` включает ветку modules при `options.isModule` (атрибут `module` на блоке).
- **Плагин:** `postcss-modules` с перехватом `getJSON` — JSON-маппинг «исходный класс → хеш» складывается в `modulesExport`.
- **Возврат:** `compileStyle` отдаёт `{ code, map, modules }`; `modules` уходит в Vite/Rollup-плагин, который инжектит объект в модуль компонента.
- **Доступ:** объект попадает в `setupState` под именем `$style` (или под значением атрибута: `<style module="theme">` даёт `theme`).
- **Типизация:** ключи классов выводятся Volar из `<style module>`; без него нужны сторонние `.d.ts`-плагины.

## 2. Визуализация (Mermaid)
```mermaid
flowchart TD
    A[SFC .vue] --> B[`<style module>` content]
    B --> C[PostCSS / css-modules plugin]
    C --> D[Generate Hashed Classes CSS]
    C --> E[Generate Mapping Object JSON]

    D --> F["CSS: ._btn_a8f2 { color: red; }"]
    E --> G["JSON: { btn: '_btn_a8f2' }"]

    G --> H[compileScript]
    H --> I["Inject into `setup()` context"]
    I --> J["setup() { const $style = { btn: '_btn_a8f2' }; }"]

    J -.-> K["Template: `<div :class='$style.btn'>`"]
```

## 3. Ссылки на исходный код (Source Code References)
- [`packages/compiler-sfc/src/compileStyle.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/compiler-sfc/src/compileStyle.ts) — опция `modules` для парсинга и бандлинга.
- Vue использует сторонние PostCSS плагины для генерации CSS модулей (`postcss-modules`).

## 4. Разбор реализации (Code Deep Dive)
Функция `compileStyle` определяет, что блок является модулем, если присутствует атрибут `module`.

```typescript
// packages/compiler-sfc/src/compileStyle.ts
export function compileStyle(options: SFCStyleCompileOptions): SFCStyleCompileResults {
  // ...
  const isModule = options.isModule
  const moduleOptions = options.modulesOptions || {}

  let modulesExport = {} // Тот самый JSON объект

  if (isModule) {
    plugins.push(
      require('postcss-modules')({
        ...moduleOptions,
        // Перехват генерации JSON маппинга
        getJSON: (cssFileName, json, outputFileName) => {
          modulesExport = json
        }
      })
    )
  }

  // Прогон через PostCSS
  const result = postcss(plugins).process(source)

  return {
    code: result.css,
    map: result.map,
    modules: modulesExport // Возвращаем маппинг в сборщик (Vite/Webpack)
  }
}
```

Далее, на уровне Vite/Rollup плагина, этот возвращенный объект `modules` вставляется в сгенерированный JS код компонента:

```javascript
// Сгенерированный код модульного компонента
import { cssClasses } from './Component.vue?vue&type=style&module=true'

export default {
  setup() {
    const __ctx = getCurrentInstance()
    // Инъекция в контекст рендера
    __ctx.setupState.$style = cssClasses
  }
}
```

## 5. Оптимизации и Edge Cases (Подводные камни)
- **Именованные модули**: Атрибут `module` может принимать значение (например, `<style module="theme">`). В таком случае объект маппинга инжектится не как `$style`, а как `theme`. Компилятор SFC обрабатывает это, извлекая значение из AST узла `node.props` блока `style`.
- **TypeScript поддержка**: В отличие от Scoped CSS, типизация CSS Modules из коробки затруднительна. Разработчикам приходится настраивать сторонние плагины (типа `typescript-plugin-css-modules`), которые генерируют `.d.ts` файлы для каждого CSS блока, чтобы `__ctx.$style.btn` имел автокомплит в шаблоне. Vue Language Tools (Volar) умеет автоматически подтягивать ключи классов из `<style module>` и выводить их типы для шаблонов без сторонних плагинов, создавая бесшовный Developer Experience.

## Связанное

- [[SFC]] — канон темы
