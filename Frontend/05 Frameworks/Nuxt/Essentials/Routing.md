# Маршрут товара в Nuxt 4

Покупатель открывает `/products/42` по ссылке из письма. Сервер должен вернуть HTML с ценой рюкзака. Когда покупатель нажмёт «Сумка», браузер перейдёт к `/products/43` внутри уже работающего приложения. Оба адреса обслуживает один файл страницы.

## Где лежат файлы

```text
Nuxt 3                       Nuxt 4
app.vue                      app/app.vue
pages/users/[id].vue         app/pages/users/[id].vue
pages/products/[id].vue      app/pages/products/[id].vue
middleware/auth.ts           app/middleware/auth.ts
server/api/                  server/api/
```

Это стандартные расположения без переопределения `srcDir`. Имя `[id]` создаёт динамический параметр, `index.vue` отвечает за корень своей папки, а `[...slug].vue` перехватывает остаток пути. Параметры адреса читай через `useRoute()` из Nuxt.

## Собираем страницу из пяти файлов

Первый файл, `app/app.vue`, даёт две ссылки и место для текущей страницы.

```vue
<template>
  <nav aria-label="Каталог">
    <NuxtLink to="/products/42">Рюкзак</NuxtLink>
    <NuxtLink to="/products/43">Сумка</NuxtLink>
  </nav>
  <NuxtPage />
</template>
```

Второй файл, `app/pages/products/[id].vue`, определяет, какой товар открыть и как показать результат.

```vue
<script setup lang="ts">
definePageMeta({
  key: route => route.path,
  validate: route => typeof route.params.id === 'string'
    && /^[1-9]\d*$/.test(route.params.id)
})

const route = useRoute()
const id = String(route.params.id)
const { data, status, error, refresh } = await useProduct(id)

if (error.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: 'Product not found', fatal: true })
}
if (import.meta.server && error.value) setResponseStatus(503)

useSeoMeta({ title: () => data.value?.name ?? 'Каталог' })
</script>

<template>
  <main>
    <p v-if="status === 'pending'" role="status">Загружаем товар…</p>
    <div v-else-if="error">
      <p role="alert">Каталог временно недоступен.</p>
      <button type="button" @click="refresh()">Повторить</button>
    </div>
    <ProductCard v-else-if="data" :product="data" />
  </main>
</template>
```

Оставшиеся три файла в том же проекте разобраны отдельно.

| Файл | За что отвечает |
| --- | --- |
| `server/api/products/[id].get.ts` | [[Server (Nitro)]] выдаёт товар или возвращает ошибку |
| `app/composables/useProduct.ts` | [[Composables (Nuxt)]] определяет ключ данных и выполняет запрос |
| `app/components/ProductCard.vue` | [[Components (Nuxt)]] показывает карточку с локальным счётчиком |

## Что произойдёт при смене адреса

`validate` проверяет форму идентификатора. Для `/products/abc` результат ложный. Если других подходящих маршрутов нет, получаем 404 до запроса к каталогу. Адрес `/products/99` корректен, но товар отсутствует. Здесь 404 приходит от Nitro, а страница явно передаёт ошибку Nuxt. При первом открытии статус относится к HTML-документу. При переходе через `NuxtLink` новый документ не запрашивается.

Для отказа сервиса оставляем доступным повтор. В этом учебном API ожидаются только корректные идентификаторы, отсутствие товара и технический сбой. Если появятся ограничения доступа, обрабатывай 401 и 403 отдельно. Код `503` выставляется только при серверном рендеринге.

Ключ страницы `route.path` создаёт новый экземпляр при смене товара. Поэтому `id` читается один раз, а количество при переходе сбрасывается. Изменение только параметров поиска не меняет этот ключ. Если состояние должно сохраняться, выбери владельца выше страницы или используй реактивный адрес запроса из [[Data Fetching]].

Для программного перехода из обработчика подойдёт `await navigateTo('/products/43')`. Правила входа на защищённые страницы вынесены в [[Middleware и авторизация (Nuxt)]].

[[Nuxt]] · [[Hydration (Nuxt)]] · [[Testing (Nuxt)]] · [Nuxt 4 · страницы](https://nuxt.com/docs/4.x/directory-structure/app/pages) · [Обработка ошибок](https://nuxt.com/docs/4.x/getting-started/error-handling)
