# Fixtures (Тестовые фикстуры)

## Что это и зачем нужно?

Фикстуры (Fixtures) — это заранее подготовленное состояние окружения или данных, необходимое для выполнения теста. 

Мы решаем боль "огромного блока `beforeEach`". Представьте, что для теста корзины вам нужно: 1) запустить браузер, 2) залогинить пользователя, 3) перейти на карточку товара, 4) нажать "Добавить". Если вы пишете это в каждом тесте, ваш код дублируется и выполняется бесконечно долго. Фикстуры позволяют инкапсулировать эту логику настройки (setup) и очистки (teardown).

## Как это работает на практике

Фикстуры особенно популярны в **Playwright** и **PyTest**. В Playwright вы можете создать кастомную фикстуру `loggedInPage` или `cartPage`. Раннер сам поймет, когда её нужно инициализировать, передаст её в тест как аргумент, а после теста автоматически очистит за собой следы (удалит юзера из БД).

```mermaid
sequenceDiagram
    participant R as Test Runner
    participant F as Fixture (todoPage)
    participant T as Test

    R->>F: 1. Setup (Создать Todo в базе)
    F-->>R: Готово
    R->>T: 2. Передача `todoPage` в тест
    T->>T: 3. Выполнение теста (click, assert)
    T-->>R: Завершение
    R->>F: 4. Teardown (Удалить Todo из базы)
```

## Фикстура с ответом на одну попытку

Для [[Форма входа — отказ и восстановление|локальной формы]] удобно вынести повторяющуюся регистрацию HTML и API. Сценарий отказа проверяет сам вход, поэтому фикстура оставляет пользователя **перед** отправкой. Положи `login.html` рядом с файлом теста и запускай из этой папки.

```ts
import { test as base, expect, type Page } from '@playwright/test'

const test = base.extend<{ login: Page }>({
  login: async ({ page }, use) => {
    const origin = 'https://catalog.test'
    await page.route(origin + '/login', route => route.fulfill({
      path: 'login.html',
      contentType: 'text/html; charset=utf-8'
    }))
    await page.route(origin + '/api/session', route =>
      route.fulfill({ status: 401, json: {} }))
    await page.goto(origin + '/login')
    await use(page)
  }
})

test('после отказа можно исправить пароль', async ({ login }) => {
  await login.getByLabel('Почта').fill('reader@example.test')
  const password = login.getByLabel('Пароль')
  await password.fill('demo-input')
  await login.getByRole('button', { name: 'Войти' }).click()
  await expect(password).toBeFocused()
})
```

`await use(page)` разделяет подготовку и завершение. Встроенная фикстура `page` уже привязана к отдельному контексту теста. После его закрытия обработчики страницы исчезнут. Если подготовка создала запись в тестовой базе, добавь удаление в `finally` вокруг `await use(...)`. Очистка `localStorage` не удаляет серверные записи.

Для тестов корзины, где вход не является предметом проверки, допустимо начать с заранее подготовленной сессии. Не дели одну изменяемую корзину между параллельными сценариями. Когда тесту нужен только объект без жизненного цикла, проще воспользоваться [[Factories]].

[[E2E (Playwright, Cypress)]] · [[Test Environments]] · [Playwright · фикстуры](https://playwright.dev/docs/test-fixtures)
