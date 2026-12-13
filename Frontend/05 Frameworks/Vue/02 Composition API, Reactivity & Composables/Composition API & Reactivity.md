---
type: hub
tags:
  - vue/reactivity
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Composition API & Reactivity

Хаб раздела: как в Vue устроено реактивное состояние, чем его читать, чем отслеживать и как выносить в переиспользуемые композаблы. Здесь карта папки и порядок, в котором темы собираются в цельную картину.

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (Vapor Mode, alien-signals). Всё в разделе — про Composition API и `<script setup lang="ts">`.

Схема: карта раздела — четыре ветки от реактивности до композаблов.

```mermaid
mindmap
  root(("Composition API"))
    "Реактивность"
      "ref и shallowRef"
      "reactive и shallowReactive"
      "computed"
      "readonly"
      "customRef"
      "Effect Scope"
    "Вотчеры"
      "watch"
      "watchEffect"
      "deep и immediate"
      "flush"
      "cleanup"
    "Шаблонные рефы"
      "Template Refs"
      "useTemplateRef"
      "Component Refs"
    "Композаблы"
      "Rules"
      "Stateful vs Stateless"
      "Async"
      "Design Patterns"
```

## С чего начать

1. [[Reactivity in Depth]] — ментальная модель: `Proxy`, `track`/`trigger`, почему Vue 3 видит добавление и удаление свойств.
2. [[Reactivity System]] — справочник по каждой функции реактивности.
3. [[watch]] и [[watchEffect]] — побочные эффекты.
4. [[Template Refs]] и [[useTemplateRef]] — доступ к DOM.
5. [[Composables (Vue Core)]] — как из этого собирать переиспользуемый код.

## ⚛️ Реактивность

| Заметка | О чём |
|---|---|
| [[ref & shallowRef]] | примитивы и объекты, `.value`, поверхностная реактивность |
| [[reactive & shallowReactive]] | прокси-объекты, ограничения, `shallowReactive` |
| [[computed]] | производные значения, кэш, writable computed, Vapor |
| [[readonly & shallowReadonly]] | защита состояния от записи, `isReadonly` |
| [[customRef & triggerRef]] | ручной контроль `track`/`trigger`, debounce-ref |
| [[markRaw]] | исключение объектов из реактивности |
| [[isRef & isReactive]] | предикаты и type guards |
| [[Effect Scope & onScopeDispose]] | группировка и остановка эффектов |

## 👀 Вотчеры

| Заметка | О чём |
|---|---|
| [[watch]] | явные источники, old/new value, опции |
| [[watchEffect]] | автоматический трекинг зависимостей |
| [[Deep & Immediate Watchers]] | `deep`, `deep: number`, `immediate`, `once`, debounce |
| [[watchPostEffect & watchSyncEffect]] | три режима `flush` и порядок относительно рендера |
| [[Cleanup & onWatcherCleanup]] | отмена запросов, `AbortController`, race conditions |
| [[Debugging Reactivity]] | почему «не обновляется» и как это поймать |

## 🎯 Шаблонные рефы

| Заметка | О чём |
|---|---|
| [[Template Refs]] | `ref` в шаблоне, `v-for`, `v-if`, функция-ref, `$refs` |
| [[useTemplateRef]] | API 3.5+, динамические имена, типизация, SSR |
| [[Component Refs & defineExpose]] | публичный API дочернего компонента, когда это антипаттерн |

## 🧩 Композаблы

| Заметка | О чём |
|---|---|
| [[Composables (Vue Core)]] | что такое композабл и зачем он нужен |
| [[Rules for Composables]] | правила именования, аргументов и возврата |
| [[Stateful vs Stateless Composables]] | состояние внутри vs чистая логика |
| [[Async Composables]] | `await`, отмена, гонки, Suspense |
| [[Composable Design Patterns]] | фабрики, фасады, инъекция зависимостей |

## Куда дальше

- [[Pinia]] и [[State, Getters & Actions]] — глобальное состояние поверх той же реактивности.
- [[VueUse (The Standard Library)]] — 200+ готовых композаблов.
- [[Testing Composables]] — как тестировать эффекты и scope.
- [[Vue Internals]] — устройство `@vue/reactivity` на уровне исходников.
- [[Optimizing Large Reactive Objects]] — производительность больших структур.

## Карта раздела

[[MOC 02 Reactivity]] — все заметки раздела запросами Dataview: уровень, статус, дата проверки.

## Связанное

- [[nextTick()]] — ожидание обновления DOM.
- [[Reactivity vs Virtual DOM Lifecycle]] — как реактивность связана с перерисовкой.
- [[Props & One-Way Data Flow]] — пропсы как readonly-состояние.
- [[Vapor Mode (No Virtual DOM)]] — мелкогранулярная реактивность без VDOM (3.6 RC).
- [[Reactivity in Depth]] — ментальная модель `Proxy` и `track`/`trigger`.

## Как это связано

```ts
// 1. состояние
const count = ref(0)
const state = reactive({ user: { name: 'Аня' } })

// 2. производное значение
const double = computed(() => count.value * 2)

// 3. побочный эффект
watch(double, (value) => console.log('double', value))

// 4. граница модуля: наружу только чтение
const safeState = readonly(state)
```

Все четыре слоя используют один механизм: `Proxy` для объектов и `RefImpl` для примитивов, `track` при чтении и `trigger` при записи. Поэтому важно не «вырвать» значение из реактивного контекста — иначе эффект просто перестанет видеть изменения (см. [[toRef, toRefs, toValue & unref]]).
