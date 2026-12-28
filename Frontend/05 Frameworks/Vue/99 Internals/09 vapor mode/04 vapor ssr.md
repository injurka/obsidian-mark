---
type: internal
tags:
  - vue/internals
  - vue/internals/vapor
level: internals
status: experimental
verified: 2026-12-28
vue_version: "3.6.0-rc.19"
canonical: "[[Vapor Mode (No Virtual DOM)]]"
---

# Как серверный HTML становится интерактивным

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · compileTemplate.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileTemplate.ts).

У одной карточки есть два результата компиляции. Серверный путь записывает HTML, а клиентский находит или создаёт узлы и устанавливает реактивные связи. Чтобы отличить их, сравним два вывода одного компилятора.

Схема перехода от «Один SFC» к «Первое обновление».

```mermaid
flowchart LR
  A["Один SFC"] --> B["Серверный вывод HTML"] --> C["Разбор браузером"] --> D["Гидратация Vapor"] --> E["Первое обновление"]
```

```js
import { parse, compileScript } from '@vue/compiler-sfc'
const source = '<script setup vapor lang="ts">' +
  'const { price } = defineProps<{ price: number }>()</script>' +
  '<template><strong>{{ price }}</strong></template>'
for (const ssr of [false, true]) {
  const { descriptor, errors } = parse(source, { filename: 'Price.vue' })
  if (errors.length) throw errors[0]
  const result = compileScript(descriptor, {
    id: 'price', inlineTemplate: true, templateOptions: { ssr }
  })
  console.log(ssr, result.content)
}
```

При `ssr: true` для этого компонента получаются `_push` и `_ssrInterpolate`. В клиентской версии видны `_template`, `_txt` и `_renderEffect`. В `compileTemplate.ts` выбор SSR-компилятора имеет приоритет перед веткой Vapor. Из результата нельзя заключить, что обе стороны генерируются одним и тем же Vapor IR.

## Когда искать расхождение

Если HTML сервера содержит стоимость в одной валюте, а клиент до гидратации выбрал другую, стартовые данные различаются. Сравните документ в Network с DOM до первого клиентского изменения. Проверьте локаль, форматирование и то, не перестроил ли браузер невалидную вложенность. В клиентском приложении на Vapor точка входа для гидратации — `createVaporSSRApp`. Обработка несовпадения зависит от вида узла и пути гидратации.

## Ссылки на исходный код

- [`packages/compiler-sfc/src/compileTemplate.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/compiler-sfc/src/compileTemplate.ts)
- [`packages/runtime-vapor/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/apiCreateApp.ts)
- [`packages/runtime-vapor/src/dom/hydration.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/hydration.ts)
- [`packages/runtime-vapor/src/dom/template.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/dom/template.ts)

## Связанное

[[static html hoisting]] · [[05 interop vdom and vapor]]
