# Что проверять у SSR-страницы товара

В [[Routing|проекте из пяти файлов]] у страницы есть три независимых результата. Сервер возвращает документ, гидратация подключает кнопку, клиентский переход заменяет данные товара. Успешный тест одного шага не подтверждает остальные.

## HTTP без браузера

Запусти сервер по инструкции [[Deployment]]. Сохрани этот блок как `check.mjs` и выполни `node check.mjs`. Если порт другой, измени `base`.

```js
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:3000'
const response = await fetch(base + '/products/42')
assert.equal(response.status, 200)
const html = await response.text()
assert.match(html, /<h1>Городской рюкзак<\/h1>/)
assert.ok(html.includes('product:42'))

for (const [path, status] of [
  ['/api/products/abc', 400],
  ['/products/abc', 404],
  ['/api/products/99', 404],
  ['/products/99', 404]
]) {
  assert.equal((await fetch(base + path)).status, status, path)
}
```

Первое утверждение о заголовке проверяет именно разметку. Одна строка «Городской рюкзак» может присутствовать в сериализованных данных даже при пустом заголовке. Проверка ключа привязана к этому проекту с динамическим SSR и явным `product:42`.

## Компонент без реального API

Для окружения Nuxt можно использовать Vitest, `@nuxt/test-utils`, `@vue/test-utils` и DOM-окружение, например `happy-dom`. Настрой отдельный проект Nuxt по [руководству тестирования](https://nuxt.com/docs/4.x/getting-started/testing). В нём `mountSuspended` учитывает асинхронную инициализацию.

```ts
import { expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ProductCard from '~/components/ProductCard.vue'

it('увеличивает количество внутри карточки', async () => {
  const wrapper = await mountSuspended(ProductCard, {
    props: { product: { id: '42', name: 'Городской рюкзак', priceRub: 4900 } }
  })
  const button = wrapper.get('button')
  await button.trigger('click')
  expect(button.text()).toContain('Количество 2')
  wrapper.unmount()
})
```

## Что видно в браузере

В локальной production-сборке Nuxt 4.7.1 с Nitro 2.14.0 и Vue 3.5.48 проверены следующие состояния в Chrome.

| Шаг | Что наблюдалось |
| --- | --- |
| Прямое открытие 42 | Товар есть в документе, браузер не запрашивает `/api/products/42` |
| Нажатие «+1» | Количество стало 2, запроса к каталогу нет |
| Переход на 43 и возврат на 42 | По одному GET к каждому API, заголовок соответствует выбранной ссылке |
| Первый GET к 43 подменён ответом 503 | Видно действие «Повторить», после него следующий GET успешен и заголовок сменился |

Для воспроизведения подмены в Playwright после возврата на 42 перехвати один запрос. Объект `page` предоставляет тестовое окружение Playwright.

```ts
await page.route('**/api/products/43', route => route.fulfill({
  status: 503,
  json: { statusCode: 503 }
}), { times: 1 })
await page.getByRole('link', { name: 'Сумка' }).click()
await page.getByRole('button', { name: 'Повторить' }).click()
await page.getByRole('heading', { name: 'Дорожная сумка' }).waitFor()
```

У примера отключены автоматические повторы и нет общего серверного кэша. При генерации статических страниц или другом `getCachedData` число запросов может измениться. Для отдельного процесса тестового сервера смотри `setup` и `$fetch` из `@nuxt/test-utils/e2e`.

[[Components (Nuxt)]] · [[Hydration (Nuxt)]] · [[Кэширование (Nuxt)]] · [Playwright · подмена ответов](https://playwright.dev/docs/mock)
