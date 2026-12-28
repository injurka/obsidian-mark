# SEO и Метатеги

Nuxt предоставляет встроенные инструменты для управления метаданными `<head>`, что критически важно для SEO и социального шаринга (Open Graph, Twitter Cards).

## Компонент Head и useHead

Composable `useHead` позволяет задавать метатеги, скрипты и стили. Он реактивный и отлично работает как при SSR, так и на клиенте.

```vue
<script setup>
useHead({
  title: 'Моя страница',
  titleTemplate: '%s - Мой сайт',
  meta: [
    { name: 'description', content: 'Описание страницы для поисковиков' }
  ],
  link: [
    { rel: 'icon', href: '/favicon.ico' }
  ]
})
</script>
```

## useSeoMeta

Специализированный хук `useSeoMeta` делает работу с плоскими метатегами более удобной и типизированной, особенно для Open Graph.

```vue
<script setup>
useSeoMeta({
  title: 'Главная страница',
  description: 'Это главная страница моего приложения',
  ogTitle: 'Главная страница - Мой сайт',
  ogDescription: 'Это главная страница моего приложения',
  ogImage: 'https://example.com/image.png',
  twitterCard: 'summary_large_image',
})
</script>
```

## Динамический SEO

В каталоге при переходе между рюкзаком и сумкой должен меняться и заголовок вкладки. Ниже расширенный вариант вызова из [[Routing]]. Здесь `data` уже получено через `useProduct`.

```ts
useSeoMeta({
  title: () => data.value?.name ?? 'Каталог',
  description: () => data.value
    ? data.value.name + ' за ' + data.value.priceRub + ' ₽'
    : 'Каталог товаров'
})
```

Функции читают текущее значение при обновлении. Проверь тег `title` в исходном HTML при прямом входе и значение `document.title` после перехода. Если первый вариант верный, а второй устарел, проверь, не передано ли статическое значение `data.value?.name` вместо функции.

[Nuxt · useSeoMeta](https://nuxt.com/docs/4.x/api/composables/use-seo-meta)

## Конфигурация по умолчанию

В `nuxt.config.ts` можно задать метатеги, которые будут применяться ко всем страницам по умолчанию, если они не переопределены локально в компонентах.

```ts
export default defineNuxtConfig({
  app: {
    head: {
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1',
    }
  }
})
```
