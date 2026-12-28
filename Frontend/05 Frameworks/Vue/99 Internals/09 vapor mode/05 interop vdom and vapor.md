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

# Граница между VDOM и Vapor

> [!info] Канон темы
> Пользовательский API и границы применения — [[Vapor Mode (No Virtual DOM)]]. Экспериментальная версия — [Vue 3.6.0-rc.19 · vdomInterop.ts](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/vdomInterop.ts).

Пусть обычный родитель показывает оптимизированный счётчик товара. Родитель по-прежнему управляет тем, когда счётчик появляется, какие параметры получает и когда удаляется. При этом внутренний текст обновляется уже в Vapor.

Схема перехода от «VDOM-родитель» к «Обновление состояния родителя».

```mermaid
flowchart LR
  A["VDOM-родитель"] --> B["Граница interop"] --> C["Блок Vapor"] --> D["Событие изменения"] --> E["Обновление состояния родителя"]
```

```ts
import { createApp, vaporInteropPlugin } from 'vue'
import App from './App.vue'
createApp(App).use(vaporInteropPlugin).mount('#app')
```

Этот пример относится к приложению на выбранной экспериментальной версии с поддержкой компиляции Vapor. Плагин устанавливают до монтирования. Он связывает два механизма рендеринга. Атрибут `vapor` в дочернем SFC обрабатывается при сборке, установка плагина сама по себе существующие компоненты не перекомпилирует.

## Что проверять при миграции одного компонента

| Действие | Ожидаемое наблюдение |
|---|---|
| Родитель меняет цену | Обновляется текст без потери фокуса соседнего поля |
| Дочерняя кнопка отправляет событие | Родитель применяет ровно одно изменение |
| В слот передан фрагмент другого режима | Содержимое остаётся у правильного владельца при обновлении |
| Строку удалили и добавили заново | Старая подписка завершилась, событие обрабатывается один раз |

Для обратного направления, когда Vapor-родитель использует VDOM-компонент, проследите маршруты создания, обновления и размонтирования в `vdomInterop.ts`. При смешанной сборке измеряйте итоговый размер и стоимость границ. Выигрыш отдельного счётчика может оказаться меньше затрат на подключение двух рантаймов.

## Ссылки на исходный код

- [`packages/runtime-vapor/src/vdomInterop.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/vdomInterop.ts)
- [`packages/runtime-vapor/src/apiCreateApp.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/apiCreateApp.ts)
- [`packages/runtime-vapor/src/component.ts`](https://github.com/vuejs/core/blob/v3.6.0-rc.19/packages/runtime-vapor/src/component.ts)

## Связанное

[[03 vapor components and props]] · [[04 vapor ssr]] · [[Vapor Mode vs VDOM]]
