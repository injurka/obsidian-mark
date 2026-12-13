---
type: note
tags:
  - vue/core
  - vue/core/components
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# defineAsyncComponent

`defineAsyncComponent` позволяет лениво (асинхронно) загружать компоненты во Vue. Компонент будет загружен только тогда, когда он реально потребуется для рендеринга. Это мощный инструмент для **Code Splitting** (разделения кода) и уменьшения начального размера бандла.

## Базовое использование

```javascript
import { defineAsyncComponent } from 'vue'

const AsyncComp = defineAsyncComponent(() =>
  import('./components/MyComponent.vue')
)
```

## Продвинутое использование (с опциями)

```javascript
const AsyncComp = defineAsyncComponent({
  // Фабрика загрузки
  loader: () => import('./components/MyComponent.vue'),

  // Компонент, отображаемый во время загрузки
  loadingComponent: LoadingComponent,
  // Задержка перед показом loading-компонента (по умолчанию 200мс)
  delay: 200,

  // Компонент, отображаемый при ошибке
  errorComponent: ErrorComponent,
  // Таймаут загрузки, после которого покажется ошибка (по умолчанию Infinity)
  timeout: 3000,
  
  // Функция для повторной попытки при ошибке загрузки
  onError(error, retry, fail, attempts) {
    if (error.message.match(/fetch/) && attempts <= 3) {
      retry() // Повторная попытка
    } else {
      fail() // Прекращение попыток
    }
  }
})
```

Схема: состояния асинхронного компонента — от простоя до готового модуля, с отдельной веткой ошибки, из которой `onError` может вернуть загрузку назад.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Loading: компонент понадобился в рендере
    Loading --> Spinner: истёк delay, показан loadingComponent
    Loading --> Resolved: import() разрешился раньше delay
    Spinner --> Resolved: import() разрешился
    Spinner --> Error: reject или timeout
    Error --> Loading: onError вызвал retry
    Error --> Failed: onError вызвал fail
    Resolved --> [*]
    Failed --> [*]
```

## Главные преимущества
- Ускорение First Contentful Paint (FCP).
- Интеграция с `Suspense` для обработки асинхронных зависимостей дерева компонентов.

## Связанное

- [[Code Splitting & Chunking]]
- [[Suspense (Experimental)]]
- [[Dynamic Components]]
- [[Component Testing]]
