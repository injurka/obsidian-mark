# Собственная вкладка Nuxt DevTools

Разработчику каталога нужно видеть активный источник данных и параметры локального стенда. Для этого можно зарегистрировать вкладку в Nuxt DevTools. Панель Chrome для сетевой диагностики разобрана отдельно в [[Network Tab]].

## Регистрация в модуле

Вызовите `addCustomTab` из `setup` своего Nuxt-модуля. Адрес `/__catalog/debug` должен обслуживаться вашим локальным сервером разработки. Одна регистрация вкладки этот маршрут не создаёт.

```ts
import { defineNuxtModule } from '@nuxt/kit'
import { addCustomTab } from '@nuxt/devtools-kit'

export default defineNuxtModule({
  setup(_options, nuxt) {
    if (!nuxt.options.dev) return
    addCustomTab({
      name: 'catalog-debug',
      title: 'Каталог',
      icon: 'carbon:apps',
      view: { type: 'iframe', src: '/__catalog/debug' }
    })
  }
})
```

## Подключение и проверка

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  devtools: { enabled: true },
  modules: ['./modules/catalog-debug']
})
```

Сначала откройте путь вкладки напрямую и убедитесь, что ответ содержит нужную страницу. Если запрос завершился с 404, проверьте регистрацию пути. Если страница отдельно открывается, но внутри панели не видна, проверьте сообщения об ограничениях iframe. Сам диагностический обработчик тоже ограничьте окружением разработки. Не включайте в его ответ секретные параметры.

В проектах с ручной регистрацией можно встретить хук `devtools:customTabs`. Для одной вкладки используйте один способ регистрации, иначе при обновлении конфигурации могут появляться дубли.

[[Nuxt]] · [[Server (Nitro)]] · [Nuxt DevTools Kit](https://devtools.nuxt.com/module/guide) · [Пример регистрации вкладки](https://mokkapps.de/vue-tips/add-custom-iframe-tab-to-nuxt-dev-tools)
