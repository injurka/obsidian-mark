# File Based Routing · перенос дерева страниц без поломки ссылок

В читалке описание книги, чтение и заметки получают общую навигацию. В файловом роутере Nuxt 4 один и тот же URL может соответствовать сразу родительскому файлу и вложенной странице. При реорганизации легко перенести файл и потерять место вывода дочернего экрана.

```text
app/pages/
  books/
    [bookId].vue
    [bookId]/
      index.vue
      read.vue
      notes.vue
```

В `[bookId].vue` разместите оболочку. В корневом `app.vue` тоже нужен `<NuxtPage />`, если приложение задаёт собственный корневой компонент.

```vue
<script setup lang="ts">
const route = useRoute()
const bookPath = computed(() => "/books/" + encodeURIComponent(String(route.params.bookId)))
</script>

<template>
  <main>
    <nav aria-label="Книга">
      <NuxtLink :to="bookPath">Описание</NuxtLink>
      <NuxtLink :to="bookPath + '/read'">Читать</NuxtLink>
      <NuxtLink :to="bookPath + '/notes'">Заметки</NuxtLink>
    </nav>
    <NuxtPage />
  </main>
</template>
```

```mermaid
flowchart TD
  P["Родитель · bookId.vue"] --> O["NuxtPage"]
  O --> I["/books/42 · index.vue"]
  O --> R["/books/42/read · read.vue"]
  O --> N["/books/42/notes · notes.vue"]
```

## Проверка переноса

Сохраните список публичных адресов до перемещения файлов. После сборки откройте все три адреса напрямую и пройдите их через навигацию. Если адрес меняется, а видно только меню, проверьте `<NuxtPage />` у родителя. Если прежний адрес больше не существует, зафиксируйте [[Redirects (Роутинг)|правило перенаправления]] и проверьте сохранение номера страницы.

[[File-based Routing|Принцип файловой маршрутизации]] · [[Nuxt Architecture]] · [[Configuration Based Routing]] · [Структура страниц Nuxt](https://nuxt.com/docs/4.x/directory-structure/app/pages)
