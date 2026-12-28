# Проверка входа в настоящем браузере

На экране после авторизации появилась надпись «Добро пожаловать». Такой тест пропустит проблему, если до успеха покупатель не мог исправить ошибку с клавиатуры. Проверим три входа с одинаковой [[Форма входа — отказ и восстановление|формой]] и разными ответами сервиса.

## Что участвует в проверке

В примере работают настоящий браузер, события, отправка формы и смена фокуса. HTTP перехватывает Playwright. Это браузерная проверка интерфейса с управляемой сетью. Полный сквозной тест дополнительно проходит настоящий тестовый сервер и проверяет, например, доступ к профилю после перезагрузки. Такой тест требует изолированных данных и отдельного окружения.

## Локаторы по смыслу

| Деталь DOM | Поиск через Playwright | Что может обнаружить второй вариант |
| --- | --- | --- |
| `input[name="email"]` | `page.getByRole('textbox', { name: 'Почта' })` | У поля пропала доступная подпись |
| `#password` | `page.getByLabel('Пароль')` | Метка больше не связана с полем |
| `button[type="submit"]` | `page.getByRole('button', { name: 'Войти' })` | Кнопка лишилась роли или имени |

У поля `type="password"` нет подразумеваемой роли `textbox`. Здесь особенно полезен поиск по связанной метке. Структурный селектор подходит, когда проверяется именно атрибут DOM.

## Воспроизводимый запуск

Положи `login.html` из [[Форма входа — отказ и восстановление|примера формы]] и следующий `login.spec.ts` в один каталог. Команды запускаются из этого каталога с Node.js и npm.

```bash
npm install -D @playwright/test
npx playwright install chromium
npx playwright test login.spec.ts --repeat-each=3 --workers=2
```

```ts
import { test, expect } from '@playwright/test'

const origin = 'https://catalog.test'
test.use({ serviceWorkers: 'block' })

for (const scenario of [
  { title: 'с первого раза', firstStatus: 200 },
  { title: 'после отказа', firstStatus: 401 },
  { title: 'после сбоя сервиса', firstStatus: 503 }
]) {
  test('вход ' + scenario.title, async ({ page }) => {
    let calls = 0
    await page.route(origin + '/login', route =>
      route.fulfill({ path: 'login.html', contentType: 'text/html; charset=utf-8' }))
    await page.route(origin + '/api/session', route => {
      expect(route.request().method()).toBe('POST')
      calls++
      return route.fulfill({
        status: calls === 1 ? scenario.firstStatus : 200,
        json: {}
      })
    })
    await page.goto(origin + '/login')

    const email = page.getByRole('textbox', { name: 'Почта' })
    const password = page.getByLabel('Пароль')
    const submit = page.getByRole('button', { name: 'Войти' })
    const alert = page.getByRole('alert')
    const heading = page.getByRole('heading', { name: 'Добро пожаловать' })

    await email.fill('reader@example.test')
    await password.fill('demo-input')
    await submit.click()

    if (scenario.firstStatus === 401) {
      await expect(alert).toHaveText('Неверная почта или пароль')
      await expect(password).toHaveAccessibleDescription('Неверная почта или пароль')
      await expect(email).toHaveValue('reader@example.test')
      await expect(password).toHaveValue('')
      await expect(password).toBeFocused()
      await expect(submit).toBeEnabled()
      await password.fill('corrected-demo-input')
      await password.press('Enter')
    }
    if (scenario.firstStatus === 503) {
      await expect(alert).toHaveText('Не удалось войти. Повторите позже.')
      await expect(submit).toBeFocused()
      await submit.press('Enter')
    }

    await expect(heading).toBeVisible()
    await expect(heading).toBeFocused()
    await expect(page.getByRole('form', { name: 'Вход' })).toBeHidden()
    expect(calls).toBe(scenario.firstStatus === 200 ? 1 : 2)
  })
}
```

Счётчик находится внутри конкретного теста. Первый ответ задан сценарием, второй всегда успешен. Домен `catalog.test` обрабатывается локально. Перехват ставится до открытия страницы. Для этого варианта блокируем Service Worker, чтобы запросом управлял один механизм.

После 401 проверяются почта, очищенный пароль, фокус и доступное описание. После 503 проверяем, что пользователь может повторить отправку прямо с кнопки. Попытки считаются отдельно, чтобы заметить случайный повтор. Ожидания Playwright повторяют проверку до выполнения условия или таймаута, поэтому фиксированные паузы не нужны.

## Что делать при нестабильном падении

Запусти с `--trace on` на учебных данных и найди первую точку расхождения. Если текст появился, а фокус потерян, посмотри на порядок включения кнопки и вызова `focus()`. Если тест сообщает о двух запросах вместо одного, проверь двойную регистрацию обработчика и автоматические повторы HTTP-клиента. Запись трассы может содержать значения полей. Реальные учётные данные для такого примера не нужны.

## Как перенести сценарий в Cypress

В Cypress поставь `cy.intercept` до действия, назначь псевдоним запросу и дождись его через `cy.wait('@session')`. После ответа проверь `cy.focused()` и текст ошибки. Если реальный проект уже использует Cypress, критерии те же. Возможность Playwright создавать изолированные контексты удобно использовать, когда нужно одновременно проверить действия двух пользователей.

[[Testing (Раздел)]] · [[Test Environments]] · [[Fixtures (Тестовые данные и окружение)]] · [Playwright · локаторы](https://playwright.dev/docs/locators) · [Подмена сети](https://playwright.dev/docs/mock) · [Ожидания](https://playwright.dev/docs/test-assertions)
 · [Cypress · intercept](https://docs.cypress.io/api/commands/intercept)
