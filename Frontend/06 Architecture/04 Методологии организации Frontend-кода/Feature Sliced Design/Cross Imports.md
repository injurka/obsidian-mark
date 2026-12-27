# Кросс-импорты в Feature Sliced Design

## Суть: Изоляция соседних модулей
По основному правилу FSD слайсы импортируют другие слайсы только с нижних слоёв. Для связи близких сущностей есть адресный public API `@x` в Entities.

Мы решаем боль запутанного кода (Spaghetti Code) и циклических зависимостей. Если фича "Корзина" зависит от фичи "Авторизация", а "Авторизация" от "Корзины", мы не сможем их разделить или протестировать по отдельности.

## Как это работает на практике
Если двум фичам нужна общая логика, она должна быть спущена на слой ниже — в Entities (Сущности) или Shared (Общие компоненты).

```mermaid
graph TD
    subgraph Layer: Features
        F1[Фича: Cart] 
        F2[Фича: Auth]
    end
    
    subgraph Layer: Entities
        E[Сущность: User]
    end
    
    F1 -.->|❌ Кросс-импорт| F2
    F1 -->|✅ Импорт ниже| E
    F2 -->|✅ Импорт ниже| E
    
    style F1 fill:#f99,stroke:#333,stroke-width:2px
```

## Примеры кода

**Антипаттерн: Фича импортирует Фичу**
```ts
// ❌ Плохо: Жесткое зацепление
// features/cart/ui/CartList.tsx
import { AuthModal } from 'features/auth';

export const CartList = () => (
  <div>
    <AuthModal /> {/* Если уберём фичу Auth, CartList сломается */}
  </div>
);
```

**Правильное решение: Вынос общего стейта или композиция**
```ts
// ✅ Хорошо: Композиция на уровне Widgets или Pages
// widgets/Header/ui.tsx
import { AuthModal } from 'features/auth';
import { CartButton } from 'features/cart';

export const Header = () => (
  <header>
    <CartButton />
    <AuthModal />
  </header>
);
```

## Неочевидные нюансы
- **Преждевременная генерализация:** Разработчикам часто больно выносить логику в Entities только потому, что она понадобилась в двух фичах. Кажется, что проще сделать кросс-импорт.
- **Инфраструктура:** Без строгих правил линтера (например, `eslint-plugin-boundaries` или `@feature-sliced/eslint-config`) разработчики обязательно нарушат правило кросс-импортов.

Например, `entities/book/@x/library` открывает ограниченный контракт для `entities/library`. На верхних слоях для связанных слайсов используй композицию. [FSD Public API](https://feature-sliced.design/docs/reference/public-api)
