# React · порядок изучения

[[Маршрут Frontend|Карта Frontend]] · [[React|Оглавление]]

Иди по пунктам «Основа» сверху вниз. Вложенный список раскрывает пункт, боковые ветки относятся к предыдущему шагу основы.

## Карта

- Основа · Компоненты и данные
    > Сначала важно различать входные данные компонента и его собственное состояние. От этого зависит, как компонент обновляется.
    - Основа · [[03 Props vs State|Props vs State]]
    - Основа · [[04 Lifecycle & Hooks Intro|Lifecycle & Hooks Intro]]
    - Полезно · [[05 JSX.Element ~ ReactNode ~ React Component|JSX.Element ~ ReactNode ~ React Component]]
    - Основа · [[02 Components (Server vs Client)|Components (Server vs Client)]]
    - Углубление · [[01 Virtual DOM & Fiber Architecture|Virtual DOM & Fiber Architecture]]
- Полезно · Стили и UI
    > Пригодится при выборе способа изолировать стили и переиспользовать готовые компоненты.
    - Основа · [[02 CSS Modules|CSS Modules]]
    - По выбору · [[01 Tailwind CSS|Tailwind CSS]]
    - По выбору · [[03 CSS-in-JS (Emotion, Styled Components)|CSS-in-JS (Emotion, Styled Components)]]
    - Основа · [[04 Component Libraries (Shadcn UI, Radix, MUI)|Component Libraries (Shadcn UI, Radix, MUI)]]
- Справочник · [[История версий (React)]]
- Основа · Хуки
    > После состояния переходи к эффектам, ссылкам и контексту. Собственные хуки объединяют повторяющуюся логику.
    - Основа · [[01 useState & useReducer|useState & useReducer]]
    - Основа · [[02 useEffect & useLayoutEffect|useEffect & useLayoutEffect]]
    - Основа · [[03 useRef & useImperativeHandle|useRef & useImperativeHandle]]
    - Основа · [[05 useContext|useContext]]
    - Основа · [[06 Custom Hooks|Custom Hooks]]
    - Полезно · [[04 useMemo & useCallback|useMemo & useCallback]]
    - Углубление · [[07 Concurrent Hooks (useTransition, useDeferredValue)|Конкурентный рендеринг]]
    - Углубление · [[08 New Hooks (use, useOptimistic, useActionState, useFormStatus)|Хуки React 19]]
- Основа · Состояние
    > Как поделиться состоянием между компонентами. Библиотеки можно сравнивать по тому, какую задачу они решают в конкретном приложении.
    - Основа · [[01 Context API|Context API]]
    - Полезно · [[02 Redux Toolkit (RTK) & RTK Query|Redux Toolkit (RTK) & RTK Query]]
    - По выбору · [[03 Zustand|Zustand]]
    - По выбору · [[04 Jotai & Recoil|Jotai & Recoil]]
    - По выбору · [[06 XState|XState]]
    - По выбору · [[05 MobX|MobX]]
- Основа · Роутинг
    > Как связать адрес с деревом экранов. Для первого прохода достаточно одного роутера.
    - Основа · [[01 React Router v7|React Router v7]]
    - По выбору · [[02 TanStack Router|TanStack Router]]
- Основа · Данные и кэш
    > Здесь фокус на данных сервера, их актуальности и повторном использовании между экранами.
    - Основа · [[01 TanStack Query (React Query)|TanStack Query (React Query)]]
    - По выбору · [[02 SWR|SWR]]
    - По выбору · [[03 Apollo Client (GraphQL)|Apollo Client (GraphQL)]]
- Углубление · RSC и серверные действия
    > Для приложений, которые переносят часть загрузки, рендеринга и операций изменения данных на сервер.
    - Основа · [[01 Introduction to RSC|Introduction to RSC]]
    - Основа · [[02 Data Fetching with RSC|Data Fetching with RSC]]
    - Основа · [[03 Server Actions & Mutations|Server Actions & Mutations]]
    - Полезно · [[04 Streaming & Suspense|Streaming & Suspense]]
- По выбору · Метаплатформы
    > Разные способы собрать приложение на React. Выбор зависит от целевой платформы и требований к рендерингу.
    - Основа · [[04 Vite|Vite]]
    - Основа · [[01 Next.js|Next.js]]
    - По выбору · [[02 Remix|Remix]]
    - По выбору · [[03 Expo (React Native)|Expo (React Native)]]
- Основа · Тестирование
    > От отдельной функции через поведение компонента к сценарию в браузере.
    - Основа · [[01 Vitest & Jest|Vitest & Jest]]
    - Основа · [[02 React Testing Library (RTL)|React Testing Library (RTL)]]
    - Основа · [[03 E2E Testing (Playwright, Cypress)|E2E Testing (Playwright, Cypress)]]
- Полезно · Производительность
    > Профилирование помогает узнать, что вызывает лишние обновления, и выбрать место для оптимизации.
    - Основа · [[04 Profiler & DevTools|Profiler & DevTools]]
    - Основа · [[01 Memoization|Memoization]]
    - Полезно · [[03 React Compiler (React Forget)|React Compiler (React Forget)]]
    - Основа · [[02 Code Splitting & Lazy Loading|Code Splitting & Lazy Loading]]
- Основа · Архитектура
    > Как организовать компоненты и зависимости, когда у приложения становится больше экранов и общих функций.
    - Основа · [[01 Error Boundaries|Error Boundaries]]
    - Основа · [[02 Compound Components|Compound Components]]
    - Полезно · [[03 HOCs & Render Props|HOCs & Render Props]]
    - Углубление · [[04 Micro-frontends|Micro-frontends]]
- Полезно · Прикладные задачи
    > Примеры того, как знакомые хуки и компоненты сочетаются в конкретных интерфейсах.
    - Основа · [[03 Accessibility (a11y)|Accessibility (a11y)]]
    - Основа · [[04 Internationalization (i18n)|Internationalization (i18n)]]
    - Основа · [[05 Authentication & Authorization|Authentication & Authorization]]
    - Полезно · [[01 WebSockets & Real-time|WebSockets & Real-time]]
    - Полезно · [[02 Web Workers|Web Workers]]
- Справочник · Примеры хуков
    > Подборка реализаций, к которым удобно вернуться при написании собственного хука.
    - Основа · [[Handbook (React)]]
    - Основа · [[Hooks]]
    - Основа · [[use-outside-click.ts]]
    - Полезно · [[use-network-change.ts]]
    - Основа · [[use-resize-window.ts]]
    - Полезно · [[use-resize-content.ts]]
