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

# lazy-load-component-if-visible

```ts
import {
  h,
  defineAsyncComponent,
  defineComponent,
  ref,
  onMounted,
  AsyncComponentLoader,
  Component,
} from 'vue';

type ComponentResolver = (component: Component) => void

export const lazyLoadComponentIfVisible = ({
  componentLoader,
  loadingComponent,
  errorComponent,
  delay,
  timeout
}: {
  componentLoader: AsyncComponentLoader;
  loadingComponent: Component;
  errorComponent?: Component;
  delay?: number;
  timeout?: number;
}) => {
  let resolveComponent: ComponentResolver;

  return defineAsyncComponent({
    // the loader function
    loader: () => {
      return new Promise((resolve) => {
        // We assign the resolve function to a variable
        // that we can call later inside the loadingComponent 
        // when the component becomes visible
        resolveComponent = resolve as ComponentResolver;
      });
    },
    // A component to use while the async component is loading
    loadingComponent: defineComponent({
      setup() {
        // We create a ref to the root element of 
        // the loading component
        const elRef = ref();

        async function loadComponent() {
            // `resolveComponent()` receives the
            // the result of the dynamic `import()`
            // that is returned from `componentLoader()`
            const component = await componentLoader()
            resolveComponent(component)
        }

        onMounted(async() => {
          // We immediately load the component if
          // IntersectionObserver is not supported
          if (!('IntersectionObserver' in window)) {
            await loadComponent();
            return;
          }

          const observer = new IntersectionObserver((entries) => {
            if (!entries[0].isIntersecting) {
              return;
            }

            // We cleanup the observer when the 
            // component is not visible anymore
            observer.unobserve(elRef.value);
            await loadComponent();
          });

          // We observe the root of the
          // mounted loading component to detect
          // when it becomes visible
          observer.observe(elRef.value);
        });

        return () => {
          return h('div', { ref: elRef }, loadingComponent);
        };
      },
    }),
    // Delay before showing the loading component. Default: 200ms.
    delay,
    // A component to use if the load fails
    errorComponent,
    // The error component will be displayed if a timeout is
    // provided and exceeded. Default: Infinity.
    timeout,
  });
};
```

Схема: как заглушка ждёт пересечения с вьюпортом и только потом запускает динамический `import()`.

```mermaid
flowchart TD
  A["lazyLoadComponentIfVisible"] --> B["defineAsyncComponent с отложенным промисом"]
  B --> C["сначала рендерится loadingComponent"]
  C --> D{"IntersectionObserver есть в window?"}
  D -->|"нет"| E["loadComponent сразу"]
  D -->|"да"| F["observer.observe на корне заглушки"]
  F --> G{"isIntersecting?"}
  G -->|"нет"| F
  G -->|"да"| H["observer.unobserve"]
  H --> E
  E --> I["await componentLoader: dynamic import"]
  I --> J["resolveComponent(component)"]
  J --> K["вместо заглушки рендерится компонент"]
```

## Usage

```vue
<script setup lang="ts">
import Loading from './components/Loading.vue';
import { lazyLoadComponentIfVisible } from './utils';

const LazyLoaded = lazyLoadComponentIfVisible({
  componentLoader: () => import('./components/HelloWorld.vue'),
  loadingComponent: Loading,
});
</script>

<template>
  <LazyLoaded />
</template>
```

## Связанное

- [[defineAsyncComponent]]
- [[Lazy Loading Routes]]
- [[Code Splitting & Chunking]]
- [[Suspense (Experimental)]]
- [[Utils (Vue)]]
