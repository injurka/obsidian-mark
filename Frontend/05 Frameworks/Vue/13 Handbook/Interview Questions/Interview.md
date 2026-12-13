---
type: hub
tags:
  - vue/handbook
  - vue/handbook/interview
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Interview Questions (Vue)

Разборы вопросов, которые реально задают на собеседованиях по Vue. Формат — «вопрос → короткий ответ → глубина → типичная ошибка».

## Вопросы с разборами

| Вопрос | Заметка | О чём |
|---|---|---|
| Как устроена реактивность Vue 3? | [[reactivity-mechanisms]] | Proxy, track/trigger, отличия от Vue 2, `ref` vs `reactive` |
| В каком порядке вызываются хуки? | [[lifecycle-order]] | Родитель/ребёнок, mounted/updated, SSR |
| Слоты или props? | [[slots-vs-props]] | Композиция, scoped-слоты, когда что |
| Как написать свою директиву? | [[custom-directive]] | Хуки директив, аргументы, модификаторы, `binding` |
| Как работает кастомный `v-model`? | [[custom-v-model]] | `modelValue`/`update:modelValue`, `defineModel`, модификаторы |

## Как готовиться

1. Отвечай вслух и коротко — 30–60 секунд на вопрос, потом углубляйся по просьбе.
2. На каждый вопрос держи пример кода: без примера ответ выглядит выученным.
3. Знай ограничения: Suspense экспериментален, Vapor — RC, Reactivity Transform удалён.
4. Умей сравнить с React/Svelte, но без религии: называй trade-off, а не «лучше/хуже».

## Связанное

- [[Vue]] — карта базы знаний.
- [[Reactivity in Depth]] — глубина по реактивности.
- [[Performance Optimization]] — частый блок вопросов.
- [[Security: XSS, CSRF & CSP]] — спрашивают на сеньорских позициях.
