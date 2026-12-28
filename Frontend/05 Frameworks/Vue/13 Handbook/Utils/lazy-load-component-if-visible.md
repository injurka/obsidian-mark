---
type: note
tags:
  - vue/handbook
  - vue/handbook/utils
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Загрузка отзывов при появлении в области просмотра

Карточка товара нужна уже в первом HTML. Отзывы внизу страницы можно загрузить позже. Задача состоит из двух шагов. Сначала наблюдаем за видимостью заглушки конкретного экземпляра. Только после появления создаём поддерево асинхронного компонента, которое запускает загрузку.

## Файл lazy-load-component-if-visible.ts

Нужны Vue и сборщик с поддержкой динамического `import()`. Наблюдатель создаётся внутри `setup` каждого экземпляра. Описание асинхронного компонента создаётся один раз на вызов фабрики, так что успешно загруженный компонент можно использовать повторно.

```ts
import {
  defineAsyncComponent, defineComponent, h, onMounted, onBeforeUnmount, ref,
  type AsyncComponentLoader, type Component
} from 'vue'

export function lazyLoadComponentIfVisible(options: {
  componentLoader: AsyncComponentLoader<Component>
  loadingComponent: Component
  errorComponent?: Component
  delay?: number
  timeout?: number
}) {
  const Content = defineAsyncComponent({
    loader: options.componentLoader,
    loadingComponent: options.loadingComponent,
    errorComponent: options.errorComponent,
    delay: options.delay ?? 0,
    timeout: options.timeout,
    suspensible: false
  })

  return defineComponent({
    name: 'WhenVisible',
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const anchor = ref<HTMLElement | null>(null)
      const visible = ref(false)
      let observer: IntersectionObserver | undefined
      let disposed = false

      function show() {
        if (disposed || visible.value) return
        observer?.disconnect()
        observer = undefined
        visible.value = true
      }

      onMounted(() => {
        if (!anchor.value || typeof window.IntersectionObserver !== 'function') {
          show()
          return
        }
        observer = new window.IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) show()
        })
        observer.observe(anchor.value)
      })

      onBeforeUnmount(() => {
        disposed = true
        observer?.disconnect()
        observer = undefined
      })

      return () => visible.value
        ? h(Content, attrs, slots)
        : h('div', { ref: anchor, style: { minHeight: '12rem' } },
            [h(options.loadingComponent)])
    }
  })
}
```

## Подключение

Положи рядом файл `Reviews.vue`. Для первой проверки достаточно `<template><p>Отзывы о товаре</p></template>`. В реальной карточке место отзывов должно находиться ниже первого экрана.

```vue
<script setup lang="ts">
import { h } from 'vue'
import { lazyLoadComponentIfVisible } from './lazy-load-component-if-visible'

const Reviews = lazyLoadComponentIfVisible({
  componentLoader: () => import('./Reviews.vue'),
  loadingComponent: () => h('p', 'Раздел отзывов'),
  errorComponent: () => h('p', { role: 'alert' }, 'Отзывы недоступны'),
  timeout: 10000
})
</script>

<template>
  <Reviews />
</template>
```

Схема показывает два пути запуска и завершение наблюдения, если страница была закрыта раньше.

```mermaid
flowchart TD
  A["SSR и первый рендер показывают заглушку"] --> B["onMounted"]
  B --> C{"Доступен IntersectionObserver?"}
  C -->|Нет| D["Сразу показать асинхронный компонент"]
  C -->|Да| E["Наблюдать за контейнером"]
  E -->|Есть пересечение| F["disconnect и visible = true"]
  E -->|Удаление до пересечения| G["disconnect без запуска import"]
  F --> D
  D --> H["Запуск componentLoader"]
  H -->|Успех| I["Отзывы"]
  H -->|Ошибка| J["errorComponent"]
```

## Что происходит до и после пересечения

- На сервере и при первом клиентском рендере создаётся одинаковая заглушка. Минимальная высота даёт наблюдателю реальную область. Подбери её по ожидаемому размеру отзывов, чтобы уменьшить сдвиг макета.
- Без `IntersectionObserver` после монтирования загрузка начинается сразу. Обработчик учитывает все записи очередного уведомления и отключается при первом пересечении.
- Параметры `delay` и `timeout` относятся к загрузке после запуска асинхронного компонента. Долгое ожидание прокрутки не тратит этот таймаут. При положительном `delay` между удалением заглушки и появлением загрузочного компонента возможен пустой промежуток.
- При `suspensible: false` состояниями ожидания и ошибки управляет асинхронный компонент. Родительская граница Suspense не подменяет этот интерфейс ожидания.

## Проверка и границы

Открой две копии компонента. Удали первую до появления в окне и прокрути до второй. Удалённая копия должна отключить наблюдатель, вторая — показать отзывы. В тесте без API наблюдения должен работать немедленный запуск. Для проверки ветки ошибки временно передай `componentLoader: async () => { throw new Error('demo') }` и проверь сообщение.

Отключение наблюдателя не отменяет уже начавшийся динамический импорт. Если на странице нужен серверный HTML самих отзывов, рассмотри `hydrateOnVisible` в Vue 3.5. Этот механизм откладывает гидратацию уже отрисованного содержимого. В данном рецепте исходный HTML содержит только заглушку.

[[defineAsyncComponent]] · [[Lazy Loading Routes]] · [[Code Splitting & Chunking]] · [[Suspense (Experimental)]] · [[Utils (Vue)]] · [Vue · асинхронные компоненты](https://vuejs.org/guide/components/async.html) · [MDN · disconnect](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver/disconnect)
