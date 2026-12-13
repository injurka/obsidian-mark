---
type: internal
tags:
  - vue/internals
  - vue/internals/tooling
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# TypeScript Internal Setup

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Здесь — устройство исходников и ссылки на код.

## Концепция и Архитектура (Mental Model)

- **Корневой `tsconfig.json`:** `strict: true` и `paths` (`"@vue/*": ["packages/*/src"]`) — резолв исходников монорепы без предварительной сборки.
- **Пакеты подключены через Project References,** проверка типов — `tsc --noEmit`.
- **Типы не эмитятся esbuild'ом:** `.d.ts` получают `tsc --emitDeclarationOnly`, затем API Extractor сворачивает их в один плоский файл.
- **`@internal` в JSDoc** вырезается API Extractor'ом — внутренние интерфейсы не попадают в публичный `.d.ts`.
- **Классы почти не используются** (`class VNode` отсутствует): методы классов плохо манглятся Terser'ом, обычные объекты и замыкания — хорошо.

## Визуализация (Mermaid)

```mermaid
graph TD
    subgraph "TS Configuration Structure"
        Root[tsconfig.json<br>Base compiler options] --> P1[packages/reactivity/tsconfig.json]
        Root --> P2[packages/runtime-core/tsconfig.json]
    end

    subgraph "Type Generation Pipeline"
        TS[TypeScript Source] --> TSC[tsc --emitDeclarationOnly<br>Generates raw d.ts files]
        TSC --> AE[API Extractor<br>api-extractor.json]
        AE --> Out[dist/vue.d.ts<br>Flat, rolled-up declarations]
    end
```

## Ссылки на исходный код
- `tsconfig.json` (корень) — базовые настройки компилятора (`strict`, `target`, `moduleResolution`).
- `packages/*/tsconfig.json` — конфигурация пакетов с использованием Project References.
- `api-extractor.json` в корне или пакетах — конфиг для сворачивания типов.
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

В базовом `tsconfig.json` задаются строгие правила. Vue использует `paths` для резолва внутренних пакетов в монорепозитории без предварительной сборки:

```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@vue/compat/*": ["packages/vue-compat/src/*"],
      "@vue/*": ["packages/*/src"]
    },
    "strict": true
  }
}
```

Для того чтобы TypeScript-компилятор понимал, что он работает с изолированными пакетами, Vue использует **Project References** (`"references": [{ "path": "./packages/reactivity" }]`).

Интересно, как устроен **API Extractor**. В исходниках Vue много внутренних интерфейсов и функций, которые экспортируются из модулей, но не предназначены для публичного API (например, для использования в другом пакете монорепы). Чтобы спрятать их от пользователей, используется JSDoc-тег `@internal`. API Extractor парсит код, объединяет все экспорты в один файл и вырезает всё, что помечено как `@internal`.

## Оптимизации и Edge Cases (Подводные камни)

- **Avoid Classes для минификации:** В коде Vue вы редко встретите ES6 классы (`class VNode {}`). Вместо этого используются простые объекты или замыкания. Причина: TypeScript-классы (их методы и свойства) очень плохо переименовываются минификаторами (Terser). А вот ключи обычных объектов в связке с локальными переменными минифицируются отлично.
- **Generic-ад:** В `runtime-core` интерфейс `VNode` использует generics для того, чтобы оставаться независимым от платформы (браузер это или сервер).
  ```typescript
  export interface VNode<HostNode = any, HostElement = any, ExtraProps = { [key: string]: any }> {
    el: HostNode | null;
    // ...
  }
  ```
  Это позволяет `runtime-dom` подставить `Node` и `Element` вместо `any`, обеспечивая строгую типизацию DOM-операций без прямого импорта DOM API в слой ядра.
