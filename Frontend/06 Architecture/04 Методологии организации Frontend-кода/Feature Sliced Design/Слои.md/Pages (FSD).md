# Слой Pages в Feature-Sliced Design

Page slice отвечает за конкретный экран или небольшой набор тесно связанных экранов. В FSD 2.1 страницы — отправная точка декомпозиции. Внутри страницы можно держать запросы и мутации, схему фильтра, модели, разметку и локальные тесты. [Pages First](https://feature-sliced.design/docs/guides/migration/from-v2-0) · [FSD Layers](https://feature-sliced.design/docs/reference/layers#pages)

```text
pages/catalog/
  index.ts
  api/read-catalog.ts
  model/catalog-filters.ts
  ui/CatalogPage.vue
```

Перенеси часть на нижний слой, когда у неё появился самостоятельный смысл или несколько экранов делят устойчивое поведение. Например, карточка книги может перейти в `entities/book`, большой переиспользуемый блок — в `widgets`, а примитив диалога — в `shared/ui`.

Объявление маршрута зависит от фреймворка. Адаптер маршрута может использовать публичный API страницы из `app` или файлового роутинга. Общий код для двух страниц выноси на нижний слой.

[[Обзор FSD]] · [[Правило импортов]] · [[File Based Routing]]
