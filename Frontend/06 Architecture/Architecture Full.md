# Frontend Architecture MOC

[[Frontend-Architecture-Map|Карта решений]] · [[Roadmap изучения|Маршрут изучения]] · [[Учебный кейс — читалка с офлайн-синхронизацией|Сквозной кейс]] · [[Чеклист архитектурного ревью]]

## Связанные материалы

- [[Проверка поведения по рискам|Архитектура тестирования]] · [[README - Тестирование|Справочник по тестированию]]
- [[Frontend/08 Testing/Unit (Vitest, Jest)|Модульные тесты]] · [[Frontend/08 Testing/E2E (Playwright, Cypress)|Браузерные тесты]] · [[Frontend/08 Testing/Contract (Контрактное тестирование)/Pact (Синхронизация API фронта и бэка)|Pact]]

## 00. Навигация и мета

- [[README - Навигация и мета]]
- [[Frontend-Architecture-Map]]
- [[Roadmap изучения]]
- [[Антипаттерны]]
- [[Глоссарий (Архитектура)]]
- [[Карта знаний (Навигация и мета)]]
- [[Матрица архитектурных решений]]
- [[Термины и сокращения]]
- [[Чеклист архитектурного ревью]]
- [[Чеклист выбора архитектуры]]

## 01. Фундаментальные принципы

- [[README - Фундаментальные принципы]]

### Качество дизайна

- [[Abstraction Leakage]]
- [[Afferent и Efferent Coupling]]
- [[Cohesion и Coupling]]
- [[Design for Change]]
- [[Instability]]
- [[Преждевременная абстракция]]
- [[Преждевременная оптимизация]]
- [[Технический долг]]

### Компромиссы

- [[Абстракция против читаемости]]
- [[Когда не нужна сложная архитектура]]
- [[Переиспользование против связности]]
- [[Простота против гибкости]]
- [[Универсальность против предметности]]

### Принципы проектирования

- [[Composition over Inheritance]]
- [[Convention over Configuration]]
- [[DRY (Принципы проектирования)]]
- [[Explicit over Implicit]]
- [[GRASP (Architecture Full)]]
- [[KISS (Принципы проектирования)]]
- [[Law of Demeter]]
- [[Principle of Least Knowledge]]
- [[Separation of Concerns]]
- [[Single Source of Truth (Принцип проектирования)]]
- [[YAGNI (Принципы проектирования)]]
- [[Фрактальный подход рефакторинга 7±2]]

#### SOLID

- [[Dependency Inversion Principle]]
- [[Interface Segregation Principle]]
- [[Liskov Substitution Principle]]
- [[Open Closed Principle]]
- [[Single Responsibility Principle]]
- [[SOLID во Frontend]]

## 02. Архитектурные стили и подходы

- [[README - Архитектурные стили]]

### Clean Architecture семейство

- [[Clean Architecture]]
- [[Dependency Rule]]
- [[Hexagonal Architecture (Architecture Full)]]
- [[Inbound Ports]]
- [[Onion Architecture]]
- [[Outbound Ports]]
- [[Ports and Adapters]]
- [[Use Cases]]
- [[Практика Clean Architecture во Frontend]]

### Domain Driven Design

- [[Aggregate]]
- [[Anti Corruption Layer (DDD)]]
- [[Bounded Context]]
- [[DDD во Frontend]]
- [[Domain Event]]
- [[Domain Model]]
- [[Domain Service]]
- [[Entity]]
- [[Repository]]
- [[Ubiquitous Language]]
- [[Value Object]]

### Выбор архитектурного стиля

- [[Архитектура Enterprise приложения]]
- [[Архитектура малого приложения]]
- [[Архитектура среднего приложения]]
- [[Критерии выбора]]
- [[Сравнение архитектурных стилей]]
- [[Эволюция архитектуры]]

### Модульные подходы

- [[Dynamic ESM Plugins]]
- [[Extension Points Pattern]]
- [[Microkernel Architecture]]
- [[Modular Architecture]]
- [[Plugin Architecture (Architecture Full)]]
- [[Screaming Architecture]]
- [[Self Contained Systems]]
- [[Vertical Slice Architecture]]

### Потоковые и событийные подходы

- [[Actor Model (Конкурентность и события)]]
- [[CQRS (Потоковые и событийные подходы)]]
- [[Event Bus]]
- [[Event Driven Architecture]]
- [[Event Sourcing (Потоковые и событийные подходы)]]
- [[Observer Pattern]]
- [[Pub Sub]]
- [[Reactive Architecture]]

### Слоистые архитектуры

- [[Layered Architecture]]
- [[N Tier Architecture]]
- [[Presentation Application Domain Infrastructure]]
- [[Нарушения слоистой архитектуры]]
- [[Правила зависимостей между слоями]]

## 03. Границы приложения и модульность

- [[README - Границы и модульность]]

### Границы и декомпозиция

- [[Bounded Context во Frontend]]
- [[Shared Kernel]]
- [[Вертикальная декомпозиция]]
- [[Горизонтальная декомпозиция]]
- [[Границы модулей]]
- [[Декомпозиция по доменам]]
- [[Декомпозиция по командам]]
- [[Декомпозиция по слоям]]
- [[Декомпозиция по фичам]]

### Контракты модулей

- [[Anti Corruption Layer (Контракты модулей)]]
- [[DTO (Границы модулей)]]
- [[Facade Pattern]]
- [[Internal API модуля]]
- [[Mapping между моделями]]
- [[Public API модуля]]
- [[Версионирование контрактов]]
- [[Контракты и инварианты]]

### Контроль границ

- [[Dependency Cruiser]]
- [[ESLint Boundaries]]
- [[Nx Module Boundaries]]
- [[Архитектурные тесты]]
- [[Визуализация графа зависимостей]]

### Управление зависимостями

- [[Barrel Exports]]
- [[Composition Root]]
- [[Dependency Constraints (Слои и модули)]]
- [[Dependency Graph]]
- [[Dependency Injection]]
- [[Dependency Inversion (Управление зависимостями)]]
- [[Path Aliases]]
- [[Service Locator]]
- [[Направление зависимостей]]
- [[Циклические зависимости]]

## 04. Методологии организации Frontend-кода

- [[README - Методологии]]

### Atomic Design

- [[README - Atomic Design]]
- [[Atomic Design и Design System]]
- [[Atoms]]
- [[Molecules]]
- [[Organisms]]
- [[Pages (Atomic Design)]]
- [[Templates]]
- [[Ограничения Atomic Design]]

### Feature Sliced Design

- [[README - FSD]]
- [[Cross Imports]]
- [[Public API]]
- [[Антипаттерны FSD]]
- [[Миграция на FSD]]
- [[Обзор FSD]]
- [[Основные концепции]]
- [[Правило импортов]]
- [[Сегменты]]
- [[Слайсы]]

#### Слои

- [[App]]
- [[Entities]]
- [[Features]]
- [[Pages (FSD)]]
- [[Processes]]
- [[Shared (FSD)]]
- [[Widgets]]

### Альтернативные подходы

- [[Bulletproof React]]
- [[Colocation]]
- [[Ducks Pattern]]
- [[Feature Folders]]
- [[FEOD]]
- [[Package by Feature]]
- [[Package by Layer]]
- [[Pragmatic Architecture]]

### Сравнение методологий

- [[FSD против Atomic Design]]
- [[FSD против DDD]]
- [[Layer First против Feature First]]
- [[Выбор структуры проекта]]

## 05. Компонентная архитектура

- [[README - Компонентная архитектура]]

### React архитектура

- [[Context API]]
- [[Custom Hooks]]
- [[Error Boundaries (React)]]
- [[Hooks как архитектурный слой]]
- [[Portals]]
- [[Props Drilling]]
- [[React Component Model]]
- [[Server Actions (React архитектура)]]
- [[Server Components (React архитектура)]]
- [[Suspense Boundaries]]

### Жизненный цикл UI

- [[Animation Architecture]]
- [[Empty States]]
- [[Error States]]
- [[Loading States]]
- [[Optimistic UI]]
- [[Partial States]]
- [[Skeleton Architecture]]

### Паттерны композиции

- [[Composition over Configuration]]
- [[Compound Components (Архитектура)]]
- [[Controlled Props Pattern]]
- [[Flexible Compound Components]]
- [[Headless Components]]
- [[Higher Order Components]]
- [[Provider Pattern]]
- [[Render Props]]
- [[Slots]]
- [[State Reducer Pattern]]

### Проектирование компонентов

- [[Component API Design]]
- [[Container и Presentational Components]]
- [[Controlled и Uncontrolled Components]]
- [[Events Design]]
- [[Imperative API]]
- [[Props Design]]
- [[Smart и Dumb Components]]
- [[Stateful и Stateless Components]]
- [[Границы компонентов]]
- [[Ответственность компонента]]
- [[Полиморфные компоненты]]
- [[Универсальные и предметные компоненты]]

## 06. Design System и UI Platform

- [[README - Design System]]

### Инструменты

- [[Design to Code]]
- [[Documentation as Code (Дизайн-система)]]
- [[Figma Integration]]
- [[Storybook]]
- [[Visual Regression Testing]]

### Система компонентов

- [[Components (Design System)]]
- [[Form System]]
- [[Foundations]]
- [[Icons System]]
- [[Illustrations System]]
- [[Layout System]]
- [[Patterns]]
- [[Primitives]]

### Стратегия дизайн-системы

- [[Adoption Strategy]]
- [[Contribution Model]]
- [[Governance]]
- [[UI Kit и Design System]]
- [[Версионирование]]
- [[Зачем нужна Design System]]
- [[Миграция между версиями]]

### Темизация и бренды

- [[Dark Mode (Дизайн-система)]]
- [[Multi Brand Architecture]]
- [[Multi Theme Architecture]]
- [[Runtime Theming]]
- [[Theming (Дизайн-система)]]
- [[White Label]]

### Токены

- [[Component Tokens]]
- [[Design Token Formats]]
- [[Design Tokens (Токены)]]
- [[Primitive Tokens]]
- [[Semantic Tokens]]
- [[Token Naming]]
- [[Token Transformations]]

## 07. Данные, состояние и бизнес-логика

- [[README - Данные и состояние]]

### Библиотеки

- [[Effector]]
- [[Jotai]]
- [[MobX]]
- [[Pinia и Pinia Colada]]
- [[Recoil]]
- [[Redux Toolkit]]
- [[Redux]]
- [[RTK Query]]
- [[SWR]]
- [[TanStack Query]]
- [[XState]]
- [[Zustand]]

### Модель состояния

- [[Derived State]]
- [[Ephemeral State]]
- [[Form State]]
- [[Global Client State]]
- [[Local UI State]]
- [[Normalized State]]
- [[Persisted State]]
- [[Server State]]
- [[Single Source of Truth (Модель состояния)]]
- [[State Ownership]]
- [[URL State]]

### Подходы к управлению состоянием

- [[Actor Model (Управление состоянием)]]
- [[CQRS для Frontend]]
- [[Event Driven State]]
- [[Finite State Machines]]
- [[Flux Architecture]]
- [[Reactive State]]
- [[Redux Architecture]]
- [[Frontend/06 Architecture/07 Данные, состояние и бизнес-логика/Подходы к управлению состоянием/Signals|Signals]]
- [[State Machines]]

### Синхронизация состояния

- [[Conflict Resolution (Синхронизация состояния)]]
- [[CRDT (Коллаборативное редактирование)]]
- [[Cross Tab Synchronization]]
- [[Eventual Consistency]]
- [[Offline First (Синхронизация состояния)]]
- [[Optimistic Updates]]
- [[Pessimistic Updates]]
- [[Race Conditions]]
- [[State Persistence]]

### Формы

- [[Form Architecture]]
- [[Form State Management]]
- [[Multi Step Forms]]
- [[React Hook Form]]
- [[Schema Validation]]
- [[Validation]]

### Хранение данных на клиенте

- [[Local Storage vs Session Storage vs Cookies]]
- [[ORM для IndexedDB]]
- [[Управление квотами браузера]]

## 08. API, сетевой слой и интеграции

- [[README - API и интеграции]]

### AI и интеграция с LLM

- [[Architecting AI Interfaces]]
- [[Local AI и WebNN]]
- [[Streaming Responses]]

### API стили

- [[GraphQL]]
- [[gRPC Web]]
- [[Frontend/06 Architecture/08 API, сетевой слой и интеграции/API стили/REST|REST]]
- [[RPC]]
- [[Server Sent Events (Архитектура)]]
- [[Webhooks]]
- [[WebRTC Architecture]]
- [[WebSocket (Архитектура)]]

### Контракты и модели

- [[API Models]]
- [[API Versioning]]
- [[Code Generation]]
- [[Contract First]]
- [[Domain Models]]
- [[DTO (API контракты)]]
- [[GraphQL Schema]]
- [[Mapping]]
- [[OpenAPI]]
- [[Runtime Validation (API контракты)]]
- [[Schema Evolution]]

### Паттерны интеграции

- [[Adapter Pattern]]
- [[Aggregator Pattern]]
- [[Anti Corruption Layer (Интеграция с Legacy)]]
- [[API Composition]]
- [[API Gateway]]
- [[BFF Backend For Frontend]]
- [[Strangler Fig Pattern (API миграция)]]

### Сетевой слой

- [[Axios]]
- [[Fetch (Архитектура)]]
- [[HTTP Client Abstraction]]
- [[Frontend/06 Architecture/08 API, сетевой слой и интеграции/Сетевой слой/Interceptors|Interceptors]]
- [[Rate Limiting (Сетевой слой)]]
- [[Request Cancellation]]
- [[Request Deduplication]]
- [[Request Middleware]]
- [[Response Middleware]]
- [[Retry и Backoff]]
- [[Timeout Strategy]]
- [[Архитектура API Client]]

### Типовые сценарии

- [[Background Requests]]
- [[File Download]]
- [[File Upload]]
- [[Infinite Scroll]]
- [[Pagination]]
- [[Polling]]
- [[Real Time Updates]]
- [[Streaming]]

## 09. Кэширование и офлайн-архитектура

- [[README - Кэширование]]

### Offline First

- [[Background Sync]]
- [[Cache Storage]]
- [[Conflict Resolution (Offline First)]]
- [[CRDT (Offline и P2P)]]
- [[IndexedDB (Offline First)]]
- [[Offline First (Архитектура)]]
- [[Offline First Architecture]]
- [[Offline Mutations]]
- [[Plugin Offline Persistence]]
- [[Service Workers (Архитектура)]]
- [[Sync Queue]]

### PWA и Мобильный Web

- [[PWA (PWA и Мобильный Web)]]
- [[PWA Architecture]]
- [[Web Push Notifications]]
- [[Разделение Web и WebView]]

### Стратегии

- [[Cache Aside]]
- [[Cache First]]
- [[Cache Only]]
- [[Network First]]
- [[Network Only]]
- [[Stale While Revalidate]]
- [[Write Through Cache]]
- [[Стратегии кэширования]]

### Управление кэшем

- [[Cache Busting]]
- [[Cache Invalidation (Данные и API)]]
- [[Cache Keys]]
- [[Cache Tags]]
- [[Cache TTL]]
- [[Prefetching]]
- [[Preloading]]
- [[Speculative Fetching]]
- [[Инвалидация кэша]]

### Уровни кэширования

- [[Application Cache]]
- [[Browser Cache]]
- [[Cache Hierarchy]]
- [[CDN Cache]]
- [[HTTP Cache]]
- [[Server State Cache]]
- [[Service Worker Cache]]
- [[Уровни кэширования]]

## 10. Роутинг, rendering и доставка UI

- [[README - Роутинг и rendering]]

### Framework-specific архитектура

- [[Angular Universal]]
- [[Astro Architecture]]
- [[Next.js Architecture]]
- [[Nuxt Architecture]]
- [[Remix Architecture]]
- [[SvelteKit Architecture]]

### Rendering стратегии

- [[CSR]]
- [[Edge Rendering (Rendering стратегии)]]
- [[Hydration (Архитектура)]]
- [[Islands Architecture (Архитектура)]]
- [[ISR]]
- [[Partial Hydration (Rendering стратегии)]]
- [[Progressive Hydration (Rendering стратегии)]]
- [[Resumability (Rendering стратегии)]]
- [[Server Actions (Rendering)]]
- [[Server Components (Rendering)]]
- [[SSG]]
- [[SSR]]
- [[Streaming SSR (Архитектура)]]

### Выбор стратегии

- [[Dynamic и Static Content]]
- [[Performance и Rendering]]
- [[Personalization]]
- [[Rendering Strategy Selection]]
- [[SEO и Rendering]]

### Роутинг

- [[404 Routes (Роутинг)]]
- [[Configuration Based Routing]]
- [[Data Loaders (Роутинг)]]
- [[Deep Linking (Роутинг)]]
- [[Dynamic Routes (Роутинг)]]
- [[Error Routes (Роутинг)]]
- [[File Based Routing]]
- [[Layout Routes (Роутинг)]]
- [[Nested Routes (Роутинг)]]
- [[Redirects (Роутинг)]]
- [[Route Guards (Роутинг)]]
- [[Route Level Code Splitting]]
- [[Архитектура роутинга (Роутинг)]]

## 11. CSS и архитектура стилизации

- [[README - CSS архитектура]]

### Адаптивность и темы

- [[Container Queries]]
- [[CSS Custom Properties]]
- [[Dark Mode (CSS-архитектура)]]
- [[Logical Properties (Адаптивность и темы)]]
- [[Mobile First]]
- [[Responsive Design (Адаптивность и темы)]]
- [[RTL]]
- [[Theming (CSS-архитектура)]]

### Методологии

- [[BEM (Архитектура)]]
- [[CUBE CSS (Методологии)]]
- [[ITCSS (Архитектура)]]
- [[OOCSS (Архитектура)]]
- [[RSCSS]]
- [[SMACSS (Архитектура)]]
- [[Utility First CSS]]

### Основы CSS-архитектуры

- [[Cascade Layers]]
- [[Cascade]]
- [[CSS Architecture]]
- [[CSS Scope]]
- [[Naming Conventions]]
- [[Reset и Normalize]]
- [[Specificity]]
- [[Style Isolation]]
- [[Z-Index и Stacking Contexts]]
- [[Глобальные стили]]

## 12. Производительность

- [[README - Производительность]]

### JavaScript и сборка

- [[Bundle Analysis]]
- [[Chunking Strategy]]
- [[Code Splitting (JavaScript и сборка)]]
- [[Dynamic Imports]]
- [[JavaScript Cost]]
- [[Lazy Loading (JavaScript и сборка)]]
- [[Third Party Scripts]]
- [[Tree Shaking]]

### Rendering

- [[Concurrent Rendering]]
- [[Critical Rendering Path]]
- [[Long Tasks (Rendering)]]
- [[Memoization]]
- [[Reflows и Repaints]]
- [[Rendering Waterfalls]]
- [[Virtualization]]

### Метрики и бюджеты

- [[Core Web Vitals (Метрики и бюджеты)]]
- [[Lighthouse (Архитектура)]]
- [[Performance Budget]]
- [[RAIL Model]]
- [[Real User Monitoring]]
- [[WebPageTest]]

### Ресурсы

- [[CDN Optimization]]
- [[Font Loading]]
- [[Image Optimization]]
- [[preconnect]]
- [[prefetch]]
- [[preload]]
- [[Resource Hints]]

## 13. Microfrontends и Frontend Platform

- [[README - Microfrontends]]

### Delivery и эксплуатация

- [[Contract Testing]]
- [[E2E Testing]]
- [[Error Isolation]]
- [[Independent Deployment]]
- [[Independent Versioning (Микрофронтенды)]]
- [[Local Development]]
- [[Migration to Microfrontends]]

### Module Federation

- [[Dynamic Remotes]]
- [[Host и Remote]]
- [[Module Federation Pitfalls]]
- [[Runtime Plugins]]
- [[Shared Dependencies]]
- [[Singleton Dependencies]]
- [[Version Compatibility]]

### Общие платформенные части

- [[Cross App Communication]]
- [[Shared Authentication]]
- [[Shared Configuration]]
- [[Shared Design System]]
- [[Shared Observability]]
- [[Shared Routing]]
- [[Shared State]]
- [[Shell Application]]

### Основы Microfrontends

- [[Conway Law]]
- [[Team Topologies (Микрофронтенды)]]
- [[Вертикальные Microfrontends]]
- [[Горизонтальные Microfrontends]]
- [[Когда не нужны Microfrontends]]
- [[Когда нужны Microfrontends]]
- [[Что такое Microfrontends]]

### Способы интеграции

- [[Build Time Integration]]
- [[Client Side Composition]]
- [[Edge Side Composition]]
- [[iframe Integration]]
- [[Module Federation]]
- [[Run Time Integration]]
- [[Server Side Composition]]
- [[Web Components]]

## 14. Monorepo, пакеты и Build System

- [[README - Monorepo]]

### Build System

- [[Build Architecture]]
- [[Build Reproducibility]]
- [[Bundling]]
- [[Environment Variables]]
- [[ESM и CommonJS]]
- [[Import Maps]]
- [[Module Resolution]]
- [[Source Maps]]
- [[Transpilation]]

### Bundlers и компиляторы

- [[Babel]]
- [[esbuild]]
- [[Parcel]]
- [[Rollup]]
- [[Rspack]]
- [[SWC]]
- [[TypeScript Compiler]]
- [[Vite]]
- [[Webpack]]

### Monorepo

- [[Affected Projects]]
- [[Apps и Packages]]
- [[Dependency Constraints (Monorepo и Nx)]]
- [[Internal Packages]]
- [[Monorepo Architecture]]
- [[Monorepo против Polyrepo]]
- [[Package Boundaries]]
- [[Remote Cache]]
- [[Shared Libraries (Monorepo)]]
- [[Workspace Structure]]

### Версионирование и публикация

- [[Changesets]]
- [[Fixed Versioning]]
- [[Independent Versioning (Monorepo)]]
- [[Package Publishing]]
- [[Private Packages]]
- [[Semantic Versioning (Версионирование и публикация)]]

### Инструменты Monorepo

- [[Bun Workspaces]]
- [[Lerna]]
- [[npm Workspaces]]
- [[Nx]]
- [[pnpm Workspaces]]
- [[Rush]]
- [[Turborepo]]
- [[Yarn Workspaces]]

## 15. TypeScript как архитектурный инструмент

- [[README - TypeScript]]

### Безопасность типов

- [[Assertion Functions (Architecture)]]
- [[io-ts]]
- [[Runtime Validation (TypeScript)]]
- [[Strict Mode]]
- [[Type Guards (Architecture)]]
- [[unknown против any]]
- [[Valibot]]
- [[Zod]]

### Контракты

- [[API Type Generation]]
- [[GraphQL Code Generation]]
- [[OpenAPI Type Generation]]
- [[Schema First Development]]
- [[Type Level Tests]]

### Моделирование предметной области

- [[Algebraic Data Types]]
- [[Branded Types]]
- [[Discriminated Unions (Architecture)]]
- [[Domain Types]]
- [[Exhaustiveness Checking (Architecture)]]
- [[Option Maybe Type]]
- [[Result Type]]
- [[Value Objects]]

### Продвинутые типы

- [[Conditional Types (Architecture)]]
- [[Generics (Architecture)]]
- [[Mapped Types (Architecture)]]
- [[Template Literal Types (Architecture)]]
- [[Type Level Programming]]
- [[Utility Types]]

## 16. Безопасность и надежность

- [[README - Безопасность]]

### Identity и Access

- [[ABAC (Identity и Access)]]
- [[Authentication Architecture]]
- [[Authorization Architecture]]
- [[JWT (Архитектура)]]
- [[OAuth 2.0 (Архитектура)]]
- [[OpenID Connect (Архитектура)]]
- [[Permission Based UI]]
- [[PKCE]]
- [[RBAC (Identity и Access)]]
- [[Session Based Authentication]]
- [[Token Based Authentication]]
- [[Token Storage]]

### Resilience

- [[Circuit Breaker]]
- [[Error Boundaries (Resilience)]]
- [[Error Taxonomy]]
- [[Fallback UI]]
- [[Global Error Handling]]
- [[Graceful Degradation]]
- [[Idempotency]]
- [[Progressive Enhancement]]
- [[Resilience Patterns]]
- [[Retry Strategies]]

### Supply Chain Security

- [[Build Security]]
- [[CI Security]]
- [[Dependency Auditing]]
- [[Lockfiles]]
- [[Package Integrity]]
- [[Frontend/06 Architecture/16 Безопасность и надежность/Supply Chain Security/Secrets Management|Secrets Management]]

### Web Security

- [[Clickjacking (Web Security)]]
- [[Content Security Policy]]
- [[CORS (Web Security)]]
- [[CSRF (Web Security)]]
- [[Plugin Security and Isolation]]
- [[Security Headers]]
- [[Subresource Integrity]]
- [[Threat Modeling]]
- [[Trusted Types]]
- [[XSS (Web Security)]]

### Архитектура обработки ошибок

- [[00 Обзор и таксономия ошибок]]
- [[01 Подход на исключениях (Throw & Catch)]]
- [[02 Result-контейнеры и Error-first]]
- [[03 Railway Oriented Programming (ROP)]]
- [[04 Гибридная архитектура обработки]]

## 17. Observability, аналитика и эксплуатация

- [[README - Observability]]

### Feature Management

- [[A B Testing]]
- [[Canary Releases]]
- [[Feature Flags (Feature Management)]]
- [[Feature Toggle Patterns]]
- [[Kill Switch]]
- [[Remote Configuration]]

### Observability

- [[Alerting]]
- [[Distributed Tracing]]
- [[Error Tracking]]
- [[Frontend Observability]]
- [[Logging]]
- [[Metrics]]
- [[Session Replay]]
- [[Structured Logging]]
- [[Tracing]]
- [[Web Vitals Monitoring]]

### Product Analytics

- [[Analytics Architecture]]
- [[Consent Management]]
- [[Data Layer]]
- [[Event Naming]]
- [[Event Taxonomy]]
- [[Experiment Analytics]]
- [[Privacy Friendly Analytics]]

## 18. CI CD, инфраструктура и delivery

- [[README - CI CD]]

### CD

- [[Artifact Management (CI CD, инфраструктура и delivery)]]
- [[Blue Green Deployment]]
- [[Canary Deployment]]
- [[CD Architecture]]
- [[Environment Strategy]]
- [[Preview Environments]]
- [[Production]]
- [[Release Trains]]
- [[Rollback Strategy]]
- [[Staging]]

### CI

- [[Build Cache]]
- [[CI Architecture]]
- [[CI Quality Gates]]
- [[Frontend/06 Architecture/18 CI CD, инфраструктура и delivery/CI/GitHub Actions|GitHub Actions]]
- [[Frontend/06 Architecture/18 CI CD, инфраструктура и delivery/CI/GitLab CI|GitLab CI]]
- [[Parallelization]]
- [[Pipeline Stages]]

### Hosting и доставка

- [[Cache Invalidation (Статика и CDN)]]
- [[CDN]]
- [[Edge Computing]]
- [[Multi Region Delivery]]
- [[Serverless Hosting]]
- [[Static Hosting]]

### Infrastructure as Code

- [[Infrastructure as Code]]
- [[Kubernetes для Frontend]]
- [[Pulumi (Infrastructure as Code)]]
- [[Secrets in Infrastructure]]
- [[Frontend/06 Architecture/18 CI CD, инфраструктура и delivery/Infrastructure as Code/Terraform|Terraform]]

## 19. System Design для Frontend

- [[README - System Design]]

### Документирование

- [[Architecture Decision Records]]
- [[C4 Model]]
- [[Component Diagram]]
- [[Container Diagram]]
- [[Context Diagram]]
- [[Diagrams as Code]]
- [[RFC]]
- [[Sequence Diagram]]

### Масштабирование

- [[Availability]]
- [[CDN Strategy]]
- [[Concurrent Users]]
- [[Cost Optimization]]
- [[Edge Strategy]]
- [[Latency Budget]]
- [[RPS]]
- [[Scalability]]
- [[Оценка нагрузки]]

### Процесс проектирования

- [[Архитектурные компромиссы]]
- [[Допущения]]
- [[Нефункциональные требования]]
- [[Ограничения]]
- [[План эволюции]]
- [[Проверка поведения по рискам]]
- [[Сбор требований]]
- [[Функциональные требования]]

### Типовые задачи

- [[Архитектура админ-панели]]
- [[Архитектура дашборда]]
- [[Архитектура интернет-магазина]]
- [[Архитектура личного кабинета]]
- [[Архитектура медиа-платформы]]
- [[Архитектура офлайн-приложения]]
- [[Архитектура редактора]]
- [[Архитектура социальной сети]]
- [[Архитектура чата]]
- [[Учебный кейс — читалка с офлайн-синхронизацией]]

## 20. Доступность и интернационализация

- [[README - Доступность и i18n]]

### Accessibility

- [[Accessibility Architecture]]
- [[Accessibility Testing]]
- [[Accessible Forms]]
- [[Accessible Modals]]
- [[Accessible Notifications]]
- [[Focus Management]]
- [[Keyboard Navigation]]
- [[Screen Readers]]
- [[Semantic HTML]]
- [[WAI ARIA]]
- [[WCAG (Accessibility)]]

### Internationalization

- [[Date Time Currency Formatting]]
- [[ICU Message Format]]
- [[Internationalization Architecture]]
- [[Locale Routing]]
- [[Localization (Internationalization)]]
- [[Pluralization]]
- [[RTL Layout]]
- [[Translation Management]]

## 21. Архитектурное управление

- [[README - Архитектурное управление]]

### Документация

- [[ADR]]
- [[Documentation as Code (Архитектурная документация)]]
- [[RFC Process]]
- [[Технические стандарты]]

### Командные практики

- [[Code Ownership]]
- [[Frontend/06 Architecture/21 Архитектурное управление/Командные практики/CODEOWNERS|CODEOWNERS]]
- [[Frontend Platform Team]]
- [[Knowledge Sharing]]
- [[Onboarding]]
- [[Team Topologies (Организация команд)]]

### Процессы

- [[API Review]]
- [[Architecture Review]]
- [[Dependency Review]]
- [[Design Review]]
- [[Performance Review]]
- [[Security Review]]

### Эволюция и миграции

- [[Incremental Migration]]
- [[Legacy Modernization]]
- [[Migration Playbook]]
- [[Strangler Fig Pattern (Frontend миграция)]]
- [[Измерение качества архитектуры]]
- [[Управление техническим долгом]]

## 22. WebCAD и прикладные заметки

- [[Data Flow]]
- [[Deep Архитектура WebCAD]]
- [[glow]]
- [[Архитектура WebCAD]]
- [[Стек WebCAD]]

## Служебные материалы

- [[Architecture Full Prompt|Шаблон запроса для подготовки статей]]
