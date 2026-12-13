---
type: note
tags:
  - vue/testing
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# E2E Testing (Playwright, Cypress)

E2E-тест запускает собранное приложение в настоящем браузере и проходит сценарий как пользователь: открывает страницу, кликает, заполняет формы, ждёт ответа сети. Это единственный уровень, который проверяет всё вместе — роутер, стор, бандл, заголовки, CORS.

> [!info] Актуально на декабрь 2026: `@playwright/test` 1.66.0, Cypress 16.5.1. Обе поддерживают TypeScript из коробки и параллельный запуск; перед апгрейдом проверяйте breaking changes в release notes.

## Что проверять в E2E

Только пути, где цена ошибки максимальна: вход и восстановление сессии, оформление заказа или оплата, ключевая навигация, критичные формы с серверной валидацией, загрузка данных и состояния ошибок на главном экране. Пропсы, слоты и отдельные состояния — работа [[Component Testing]].

Схема: E2E-сценарий — от поднятого приложения до артефактов упавшего прогона.

```mermaid
flowchart TD
  Setup["setup-проект: логин и storageState"] --> Server["webServer: build и preview"]
  Server --> Goto["page.goto: старт сценария"]
  Goto --> Act["Действия по ролям: click, fill"]
  Act --> Net["Сеть: page.route или настоящий бэкенд"]
  Net --> Assert["Web-first ожидания: toBeVisible, toHaveURL"]
  Assert -->|"успех"| Pass["Сценарий прошёл"]
  Assert -->|"падение"| Artifacts["trace, screenshot и video"]
  Artifacts --> Retry["retries только в CI, шардирование"]
```

## Выбор инструмента

| Критерий | Playwright | Cypress |
|---|---|---|
| Браузеры | Chromium, Firefox, WebKit | Chrome-family, WebKit (экспериментально), Firefox |
| Несколько вкладок/контекстов | нативно | ограниченно |
| Несколько origin в тесте | да | через `cy.origin` |
| Параллельность | workers и шардирование | платная параллельность или ручные шарды |
| Отладка | Trace Viewer, `--ui`, codegen | time-travel, отличный DX |
| Перехват сети | `page.route` | `cy.intercept` |
| Компонентные тесты | экспериментально | стабильно, тот же раннер |

Новый проект — Playwright, особенно если нужны WebKit, мобильные эмуляции и CI без внешних сервисов. Cypress выбирают за DX, существующий набор тестов и компонентный раннер.

## Playwright: конфиг

```bash
npm i -D @playwright/test
npx playwright install --with-deps chromium
```

```ts
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['html', { open: 'never' }], ['github']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
```

`webServer` поднимает приложение перед прогоном и гасит после — отдельный шаг в CI не нужен. `trace: 'on-first-retry'` пишет трассировку только для упавших тестов.

## Fixtures

```ts
// e2e/fixtures.ts
import { expect, test as base } from '@playwright/test'
import type { Page } from '@playwright/test'

export const test = base.extend<{ catalogPage: Page }>({
  catalogPage: async ({ page }, use) => {
    await page.goto('/catalog')
    await expect(page.getByRole('heading', { name: 'Каталог' })).toBeVisible()
    await use(page)
  },
})

export { expect }
```

Фикстуры — типизированные зависимости теста: `test('имя', async ({ catalogPage }) => {})`. Логин и сидинг данных складывайте туда, а не в `beforeEach` каждого файла.

## Аутентификация через storageState

```ts
// e2e/auth.setup.ts
import { expect, test as setup } from '@playwright/test'

setup('аутентификация', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill('dev@example.com')
  await page.getByLabel('Пароль').fill('secret')
  await page.getByRole('button', { name: 'Войти' }).click()

  await expect(page).toHaveURL('/dashboard')
  await page.context().storageState({ path: 'e2e/.auth/user.json' })
})
```

```ts
// playwright.config.ts (фрагмент)
import { devices } from '@playwright/test'

projects: [
  { name: 'setup', testMatch: /auth\.setup\.ts/ },
  {
    name: 'chromium',
    use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
    dependencies: ['setup'],
  },
]
```

Логин выполняется один раз на прогон, а не в каждом тесте. `storageState` хранит cookies и `localStorage`, поэтому подходит и для JWT.

## Trace Viewer, codegen, sharding

```bash
npx playwright codegen http://localhost:5173   # запись действий в код
npx playwright test --ui                        # интерактивный режим
npx playwright show-trace test-results/*/trace.zip
npx playwright test --shard=1/3                 # шард для CI-матрицы
npx playwright test --grep @smoke               # только помеченные тесты
```

Trace Viewer показывает DOM-снапшоты по шагам, консоль, сеть и исходники — обычно именно он объясняет флак. Теги (`test('сценарий @smoke')`) позволяют гонять короткий набор на PR и полный на main.

## Стабильность

| ❌ Плохо | ✅ Хорошо |
|---|---|
| `await page.waitForTimeout(2000)` | `await expect(locator).toBeVisible()` |
| `page.locator('.btn-primary')` | `page.getByRole('button', { name: 'Купить' })` |
| `div > div:nth-child(2)` | `page.getByTestId('cart-badge')` |
| Общие данные на все тесты | каждый тест создаёт свои |
| Зависимость от порядка файлов | `fullyParallel` и изоляция контекста |

Playwright сам ждёт actionable-состояния (видимость, стабильность, отсутствие `disabled`) перед кликом. Ручные паузы нужны только для анимаций, и тогда лучше `reducedMotion: 'reduce'`, чем сон.

`data-testid` — не замена ролям: берите его, когда у элемента нет семантики (счётчик, кастомный дропдаун).

## Auth, формы, навигация

```ts
import { expect, test } from '@playwright/test'

test('логин с неверным паролем показывает ошибку', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill('dev@example.com')
  await page.getByLabel('Пароль').fill('wrong')
  await page.getByRole('button', { name: 'Войти' }).click()

  await expect(page.getByRole('alert')).toHaveText('Неверный e-mail или пароль')
  await expect(page).toHaveURL('/login')
})
```

- `fill()` ставит значение и шлёт `input` — `v-model` обновится; `type()` нужен, если важны промежуточные состояния (маски, автодополнение).
- Навигацию проверяйте `toHaveURL(/\/orders\/\d+$/)`, а не по заголовку.
- Для кастомных селектов (reka-ui, headless) кликайте по ролям: `getByRole('combobox')`, затем `getByRole('option', { name: 'Москва' })`.

## Пример: Playwright + Vue

```ts
// e2e/cart.spec.ts
import { expect, test } from './fixtures'

test.describe('корзина', () => {
  test('добавляет товар и открывает корзину @smoke', async ({ page }) => {
    await page.goto('/catalog')

    const card = page.getByTestId('product-7')
    await card.getByRole('button', { name: 'В корзину' }).click()
    await expect(page.getByTestId('cart-badge')).toHaveText('1')

    await page.getByRole('link', { name: 'Корзина' }).click()
    await expect(page).toHaveURL('/cart')
    await expect(page.getByRole('heading', { name: 'Корзина' })).toBeVisible()
    await expect(page.getByRole('row', { name: /Клавиатура/ })).toBeVisible()
  })

  test('пустая корзина показывает заглушку', async ({ page }) => {
    await page.goto('/cart')
    await expect(page.getByText('Корзина пуста')).toBeVisible()
  })
})
```

## Cypress 16

```ts
// cypress/e2e/cart.cy.ts
describe('корзина', () => {
  beforeEach(() => {
    cy.session('user', () => {
      cy.request('POST', '/api/login', { email: 'dev@example.com', password: 'secret' })
    })
    cy.visit('/catalog')
  })

  it('добавляет товар', () => {
    cy.intercept('POST', '/api/cart', { statusCode: 201, body: { id: 1 } }).as('add')

    cy.get('[data-testid="product-7"]').find('button').click()
    cy.wait('@add')

    cy.get('[data-testid="cart-badge"]').should('have.text', '1')
  })
})
```

- `cy.session()` кеширует логин между тестами — аналог `storageState`.
- `cy.intercept()` подменяет сеть, `cy.wait('@alias')` ждёт ответ.
- Команды сами ретраятся, пока не пройдут ассершены (`should`), — `cy.wait(1000)` не нужны.
- Ограничения: один браузерный контекст на тест, сложности с несколькими вкладками, платная параллельность.

## CI

```yaml
- run: npm ci
- run: npx playwright install --with-deps
- run: npx playwright test --shard=${{ matrix.shard }}/3
- uses: actions/upload-artifact@v4
  if: failure()
  with:
    name: playwright-report-${{ matrix.shard }}
    path: playwright-report/
```

- Кешируйте `~/.cache/ms-playwright` по версии пакета: установка браузеров дольше самих тестов.
- В Docker берите `mcr.microsoft.com/playwright:v1.66.0-jammy`, чтобы версии библиотек совпадали.
- Артефакты (trace, video, отчёт) сохраняйте только при падении.
- `retries: 2` — только в CI. Локально падение должно быть падением.

## Связанное

- [[Testing Strategy]]
- [[Mocking API (MSW)]]
- [[Component Testing]]
- [[Vue Router 5]]
- [[Authentication & Authorization]]
