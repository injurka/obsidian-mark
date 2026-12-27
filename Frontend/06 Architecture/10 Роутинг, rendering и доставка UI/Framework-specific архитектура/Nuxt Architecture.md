# Архитектура Nuxt

В Nuxt 4 с обычной структурой приложения Vue-страницы находятся в `app/pages/`, а Nitro-маршруты — в `server/api/` и `server/routes/`. Правила маршрутов позволяют выбрать предварительную генерацию, SSR, CSR и варианты кеширования. Проверяй реализацию правил на используемом preset, особенно для ISR и edge-платформ. [Nuxt 4 Rendering Modes](https://nuxt.com/docs/4.x/guide/concepts/rendering)

```ts
export default defineNuxtConfig({
  routeRules: {
    '/': { prerender: true },
    '/reader/**': { ssr: false },
  },
})
```

Например, лендинг заранее формируется в HTML, публичный каталог получает HTML от сервера, а читалка загружает локальные данные в браузере. Маршрут читалки всё ещё использует серверные проверки на API записи прогресса.

## Первая загрузка и мутации

- `useFetch` подходит для SSR-загрузки HTTP-данных маршрута, `useAsyncData` — когда нужно вызвать произвольную асинхронную функцию. При подходящем ключе и настройках клиент переиспользует payload при гидратации.
- Для мутации по действию пользователя используй `$fetch`. Вызов голого `$fetch` в setup универсальной страницы может привести к повторной загрузке при гидратации.
- На сервере `useFetch` на относительный маршрут передаёт контекст запроса через `useRequestFetch` с фильтрацией заголовков. Для внешнего API явно выбери пропускаемые данные. Секреты храни в серверной конфигурации, `runtimeConfig.public` доступен клиенту.
- Route middleware управляет переходом и UX. Авторизацию защищённых данных и действий выполняй в серверном обработчике. Для SSR-персонализации проверь изоляцию контекста и кеша для разных аккаунтов.

[Nuxt 4 Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching) · [useRequestFetch](https://nuxt.com/docs/4.x/api/composables/use-request-fetch)

[[Rendering Strategy Selection]] · [[Pinia и Pinia Colada]] · [[BFF Backend For Frontend]]

## Последовательность первого запроса

```mermaid
sequenceDiagram
    participant B as Браузер
    participant N as Nuxt SSR
    participant A as API
    B->>N: GET страницы
    N->>A: Загрузка данных через useFetch
    A-->>N: Ответ для текущего запроса
    N-->>B: HTML и payload
    Note over B: Гидратация с данными payload
```
