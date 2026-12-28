# Диагностика ошибок Nuxt с Sentry

Если карточка товара не открывается, ошибка может возникнуть в клиентском компоненте, в серверном рендеринге или внутри Nitro. Подключение только клиентского SDK не покажет исключение, из-за которого сервер вообще не сформировал документ.

## Где настраивается сбор ошибок

В проекте Nuxt 4 с сервером Node.js установи `@sentry/nuxt` и добавь его модуль в `nuxt.config.ts`. Конкретный адрес проекта задаётся через окружение.

```ts
export default defineNuxtConfig({
  modules: ['@sentry/nuxt/module'],
  runtimeConfig: {
    public: { sentryDsn: '' }
  }
})
```

В корневом `sentry.client.config.ts` читаем публичную настройку, которую может заполнить `NUXT_PUBLIC_SENTRY_DSN`.

```ts
import * as Sentry from '@sentry/nuxt'

const dsn = useRuntimeConfig().public.sentryDsn
Sentry.init({ dsn, enabled: Boolean(dsn), sendDefaultPii: false })
```

Серверный файл `sentry.server.config.ts` запускается при старте сервера. Для Node.js значение можно прочитать из окружения процесса.

```ts
import * as Sentry from '@sentry/nuxt'

const dsn = process.env.SENTRY_DSN
Sentry.init({ dsn, enabled: Boolean(dsn), sendDefaultPii: false })
```

DSN указывает, куда отправлять события. Секретный токен для загрузки source maps хранится отдельно в CI. Не помещай его в `runtimeConfig.public`. Настройка `sendDefaultPii: false` не очищает произвольные строки, добавленные вручную. Не записывай тело заказа, содержимое cookie и адреса с токенами.

## Какая ошибка заслуживает события

- Ожидаемый 404 товара можно учесть отдельно от аварии приложения.
- При отказе каталога важно знать, где возникло исключение и какая версия приложения его обработала. Если сервер уже сообщил об ошибке, двойная отправка с клиента может завысить счётчик.
- В тестовом окружении проверь отдельно ошибку компонента и обработчика Nitro без персональных данных. Сопоставь окружение, релиз и строку исходника. Если виден только собранный JS, проверь соответствие карт исходников загруженной версии.

[[Server (Nitro)]] · [[Deployment]] · [[Packages (Handbook)]] · [Sentry · ручная настройка для Nuxt и Node.js](https://docs.sentry.io/platforms/javascript/guides/nuxt/manual-setup/)
