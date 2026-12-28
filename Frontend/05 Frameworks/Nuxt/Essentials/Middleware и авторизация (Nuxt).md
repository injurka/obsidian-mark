# Вход на страницу и доступ к данным в Nuxt

Публичный товар доступен гостям, а список отложенных товаров принадлежит текущему покупателю. Если закрыть только ссылку «Избранное», прямой запрос к API по-прежнему возможен. Поэтому у навигации и у серверного обработчика разные обязанности.

## Проверка перехода

Пример предполагает установленный [nuxt-auth-utils](https://nuxt.com/docs/4.x/guide/recipes/sessions-and-authentication), настроенный серверный секрет `NUXT_SESSION_PASSWORD`, рабочую страницу входа и уже реализованное создание сессии. В базовый пример из пяти файлов этот модуль не входит.

В `app/middleware/auth.ts` используй целевой маршрут `to`. Именованное правило подключим только к защищённым страницам.

```ts
export default defineNuxtRouteMiddleware(to => {
  const { loggedIn } = useUserSession()
  if (!loggedIn.value && to.path !== '/login') {
    return navigateTo('/login')
  }
})
```

На странице `app/pages/favorites.vue` укажи правило и запрашивай данные текущего пользователя.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const { data, error } = await useFetch('/api/me/favorites')
</script>

<template>
  <p v-if="error">Не удалось загрузить избранное.</p>
  <p v-else>В избранном {{ data?.length ?? 0 }}</p>
</template>
```

При полном входе маршрутное middleware может выполниться на сервере и повторно при запуске клиента. При переходе через `NuxtLink` оно выполняется в приложении. Возвращай результат `navigateTo` и не записывай заказы или другие необратимые действия при проходе правила.

## Проверка запроса

В `server/api/me/favorites.get.ts` сервер сам определяет владельца по проверенной сессии. Здесь `favoritesFor` обозначает функцию репозитория приложения, а `user.id` — поле модели пользователя проекта.

```ts
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { user } = await requireUserSession(event)
  return favoritesFor(user.id)
})
```

Относительный `useFetch` при SSR передаёт подходящие заголовки входящего запроса, в том числе cookie, внутреннему обработчику. Прямой вызов API без сессии должен завершиться 401 независимо от того, посещал ли клиент страницу. Для доступа к чужому ресурсу нужна отдельная проверка полномочий.

## Два случая после входа

После успешной авторизации обнови сведения о сессии. В `setup` получи `const { fetch: refreshSession } = useUserSession()`, а в обработчике успешного входа вызови `await refreshSession()`. При выходе очисти старое персональное состояние и загрузи его заново для другого пользователя. В двух независимых сессиях проверь прямой вход, переход через ссылку и обновление страницы.

[[Routing]] · [[Server (Nitro)]] · [[Кэширование (Nuxt)]] · [Nuxt · route middleware](https://nuxt.com/docs/4.x/directory-structure/app/middleware) · [Nuxt · загрузка данных](https://nuxt.com/docs/4.x/getting-started/data-fetching)
