---
type: internal
tags:
  - vue/internals
  - vue/internals/tooling
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Vue Internals]]"
---

# Ecosystem CI

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Vue Internals]].
> Версия исходников · [Vue 3.5.47 · ecosystem-ci-trigger.yml](https://github.com/vuejs/core/blob/v3.5.47/.github/workflows/ecosystem-ci-trigger.yml).

## Концепция и Архитектура (Mental Model)

- **Отдельный репозиторий `vuejs/ecosystem-ci`** и workflow: собирает пакеты из PR и подставляет их downstream-проектам вместо релизных.
- **Подмена зависимостей** — через `pnpm.overrides` (или `npm link` / `resolutions`) в `package.json` клонированного проекта, затем `pnpm install && pnpm test`.
- **Запуск on-demand:** комментарий `/ecosystem-ci run` в PR, а не на каждый push — прогон ресурсоёмкий.
- **Baseline-проверка:** сначала downstream прогоняется со стабильным Vue; если он красный, результат с PR не считается сигналом.
- **Отчёт** постится комментарием в PR с разбивкой по проектам (Nuxt, Vite, Pinia…), поэтому видно, какой именно паттерн использования сломался.

## Визуализация (Mermaid)

```mermaid
sequenceDiagram
    participant PR as Pull Request<br/>(vuejs/core)
    participant ECI as Ecosystem CI<br/>(GitHub Actions)
    participant B as Build Vue Core
    participant D as Downstream Projects<br/>(Nuxt, Vite, Pinia)

    PR->>ECI: Trigger /ecosystem-ci
    ECI->>B: Build vue, @vue/reactivity, etc.
    B-->>ECI: Local tarballs / linked packages

    par Run Downstream Tests
        ECI->>D: Inject custom Vue build into Nuxt
        D->>D: Run Nuxt test suite
        ECI->>D: Inject into Vue Router
        D->>D: Run Router test suite
    end

    D-->>ECI: Test Results (Pass/Fail)
    ECI->>PR: Post Report Comment
```

## Ссылки на исходный код
- `.github/workflows/ecosystem-ci.yml` (или аналогичный workflow).
- Репозиторий `vuejs/ecosystem-ci` — отдельный репозиторий, который оркестрирует эту логику.
- Канон темы: [[Monorepo (pnpm workspace, Turborepo)]]

## Разбор реализации (Code Deep Dive)

Технически это работает через подмену зависимостей в пакетных менеджерах. Когда запускается Ecosystem CI для, например, Nuxt, скрипт выполняет примерно следующие шаги (упрощенно):

1. **Сборка Vue:** В ветке с PR запускается `pnpm build`, создавая свежие версии пакетов.
2. **Клонирование Downstream:** Клонируется репозиторий `nuxt/nuxt` (ветка `main`).
3. **Overrides/Resolutions:** В `package.json` клонированного Nuxt модифицируются поля `pnpm.overrides` (или используются механизмы `npm link` / `yarn resolutions`), чтобы принудительно направить разрешения `@vue/runtime-core`, `vue` и др. на только что собранные локальные директории ядра.
4. **Запуск тестов:** Выполняется `pnpm install` и `pnpm test` внутри репозитория Nuxt.

## Оптимизации и Edge Cases (Подводные камни)

- **Ложные срабатывания (False Positives):** Иногда тесты в Nuxt или Vite падают не из-за изменений во Vue, а потому что их ветка `main` сломана в данный момент. CI-скрипты спроектированы так, чтобы сначала проверять базовый статус проекта (работают ли тесты со стабильным Vue), и только если они зеленые — прогонять с тестовым Vue.
- **On-Demand Запуск:** Этот процесс очень ресурсоемкий. Он не запускается на каждый push. Обычно core-контрибьютор пишет комментарий `/ecosystem-ci run` в PR на GitHub, что триггерит GitHub Actions webhook.
- **Обратная связь:** Если тест Pinia падает из-за рефакторинга в `@vue/reactivity`, разработчик ядра сразу видит, *какой именно* паттерн использования сломался, и может либо поправить ядро, либо предупредить автора Pinia об изменении недокументированного поведения.
