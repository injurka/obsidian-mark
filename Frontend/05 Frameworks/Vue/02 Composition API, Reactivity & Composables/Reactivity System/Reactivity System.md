---
type: hub
tags:
  - vue/reactivity
  - vue/reactivity/system
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Reactivity System

Индекс функций `@vue/reactivity`, которые доступны из пакета `vue`. Каждая строка — что создаёт или проверяет функция и когда её брать. Ментальная модель — в [[Reactivity in Depth]], внутренности — в [[Vue Internals]].

> [!info] Актуально на декабрь 2026: Vue 3.5.47 (stable), Vue 3.6.0-rc.19 (ядро переписано на alien-signals, публичный API тот же).

Все функции импортируются из одного пакета:

```ts
import {
  ref, shallowRef, reactive, shallowReactive, computed,
  readonly, shallowReadonly, customRef, triggerRef, markRaw,
  toRef, toRefs, toValue, unref,
  isRef, isReactive, isProxy, isReadonly, isShallow,
  effectScope, getCurrentScope, onScopeDispose
} from 'vue'
```

Схема: дерево выбора функции — от «что это за значение» до конкретного API.

```mermaid
flowchart TD
  S["Реактивное значение"] --> Q1{"Производное от другого состояния?"}
  Q1 -->|"да"| C["computed с чистым геттером"]
  Q1 -->|"нет"| Q2{"Запретить запись снаружи?"}
  Q2 -->|"да"| RO["readonly или shallowReadonly"]
  Q2 -->|"нет"| Q3{"Примитив или замена целиком?"}
  Q3 -->|"да"| R["ref"]
  Q3 -->|"нет"| Q4{"Группа связанных полей?"}
  Q4 -->|"да"| RE["reactive"]
  Q4 -->|"нет"| R
  R --> SR["Большая структура: shallowRef"]
  RE --> SRE["Нужна скорость: shallowReactive"]
```

## Создание состояния

| Функция | Что делает | Когда брать |
|---|---|---|
| [[ref & shallowRef]] | `ref(value)` — реактивный контейнер с `.value`; глубокий для объектов | примитивы, значения, которые заменяются целиком |
| [[reactive & shallowReactive]] | `reactive(obj)` — глубокий прокси объекта | группы связанных полей, модели |
| [[computed]] | `computed(getter)` — ленивое кэширующее значение; `{ get, set }` — writable | производные данные, `v-model` на вычисляемое |
| [[readonly & shallowReadonly]] | запрет записи через прокси | публичный API модуля, защита сторов и пропсов |
| [[customRef & triggerRef]] | ручной `track`/`trigger`; `triggerRef` — форс-обновление shallowRef | debounce, интеграция с внешними источниками |
| [[Effect Scope & onScopeDispose]] | группировка эффектов и их остановка | композаблы, сервисы, плагины вне компонента |

## Утилиты и границы

| Функция | Что делает | Когда брать |
|---|---|---|
| [[toRef, toRefs, toValue & unref]] | `toRef`, `toRefs` — сохранить связь при деструктуризации; `toValue`, `unref` — развернуть вход | возврат из композаблов, аргументы `MaybeRefOrGetter` |
| [[markRaw]] | навсегда исключить объект из проксирования | инстансы библиотек, иммутабельные данные, большие списки |
| [[isRef & isReactive]] | `isRef`, `isReactive`, `isProxy`, `isReadonly`, `isShallow` — предикаты и type guards | границы API, плагины, отладочные утилиты |

## Побочные эффекты

Реактивность сама по себе только хранит состояние. Всё, что должно «сделать что-то» при изменении, живёт в вотчерах:

- [[watch]] — явный источник, old/new value, `deep`/`immediate`/`once`/`flush`.
- [[watchEffect]] — автоматический трекинг всего прочитанного.
- [[watchPostEffect & watchSyncEffect]] — готовые режимы `flush`.
- [[Cleanup & onWatcherCleanup]] — отмена предыдущего запуска.
- [[Debugging Reactivity]] — `onTrack`/`onTrigger`, DevTools, чеклист «не обновляется».

## Шаблонные рефы

Отдельная ветка «refов», не связанная с `ref()` по смыслу — это ссылки на DOM и компоненты:

- [[Template Refs]] — `ref` в шаблоне, `v-for`, `v-if`, функция-ref.
- [[useTemplateRef]] — API 3.5+ с автовыводом типов.
- [[Component Refs & defineExpose]] — доступ к публичному API ребёнка.

## Таблица «что чем проверять»

| Значение | `isRef` | `isReactive` | `isProxy` | `isReadonly` | `isShallow` |
|---|---|---|---|---|---|
| `ref(1)` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `reactive({})` | ❌ | ✅ | ✅ | ❌ | ❌ |
| `readonly({})` | ❌ | ❌ | ✅ | ✅ | ❌ |
| `shallowRef({})` | ✅ | ❌ | ❌ | ❌ | ✅ |
| `computed(get)` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `shallowReadonly({})` | ❌ | ❌ | ✅ | ✅ | ✅ |

## Правила, которые экономят время

1. **Не разрывайте связь.** `const { count } = reactiveState` теряет реактивность; `toRefs`/`toRef` её сохраняют.
2. **Производное — в `computed`, побочное — в `watch`.** Геттер `computed` обязан быть чистым.
3. **Глубина — по необходимости.** `deep: true` обходит весь граф на каждое изменение; часто хватает геттера на конкретное поле.
4. **Границы модулей — `readonly`.** Наружу отдавайте чтение, запись — через методы.
5. **Эффекты вне компонента нужно останавливать.** `effectScope` + `onScopeDispose`, иначе утечка.
6. **Сторонние инстансы — `markRaw`.** Прокси ломает библиотеки, которые полагаются на identity.

## Связанное

- [[Reactivity in Depth]] — как работает `Proxy` и зачем `track`/`trigger`
- [[Reactivity vs Virtual DOM Lifecycle]] — путь от мутации до перерисовки
- [[Composition API & Reactivity]] — хаб всего раздела
- [[Vue Internals]] — исходники `@vue/reactivity`
- [[Optimizing Large Reactive Objects]] — производительность реактивных структур
