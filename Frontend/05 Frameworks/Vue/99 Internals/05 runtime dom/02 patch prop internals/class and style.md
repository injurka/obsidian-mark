---
type: internal
tags:
  - vue/internals
  - vue/internals/runtime-dom
level: internals
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
canonical: "[[Rendering Mechanism]]"
---

# Классы и Стили (Class and Style Binding)

> Версия исходников · [Vue 3.5.47 · class.ts](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/class.ts). Листинги в заметке иллюстрируют механизм. Точную реализацию сверяйте по ссылке.

> [!info] Канон темы
> Пользовательская семантика и примеры — в [[Rendering Mechanism]].
> Здесь — устройство `runtime-dom` и ссылки на исходники.

## Концепция и Архитектура (Mental Model)

- **Два независимых модуля:** `patchClass` и `patchStyle` вызываются из `patchProp` до общей логики пропсов — это fast path для самых частых обновлений.
- **Классы:** значение приходит уже нормализованной строкой; запись идёт через `el.className`, `setAttribute` остаётся только для SVG (`className` там — `SVGAnimatedString`); `null` → `removeAttribute('class')`; `_vtc` подмешивает классы активной транзиции.
- **Стили:** для объектного значения `patchStyle` сетит новые ключи и обнуляет исчезнувшие (`prev[key]` без пары в `next`); массивы трактуются как фоллбеки; `--custom-props` идут через `style.setProperty`, `!important` снимается регуляркой и передаётся третьим аргументом `setProperty`.
- **Автопрефикс:** `autoPrefix` кэширует результат проверки на пустом `div`, поэтому повторные патчи не трогают `CSS.supports`.

## Визуализация (Mermaid)
```mermaid
sequenceDiagram
    participant P as patchProp
    participant K as patchClass
    participant S as patchStyle
    participant D as DOM
    Note over P: class-строка или объект стиля
    alt key = class
        P->>K: patchClass(el, next)
        K->>D: el.className = next
    else key = style
        P->>S: patchStyle(el, next)
        loop каждый ключ next
            S->>D: el.style[key] = value
        end
        loop лишние ключи
            S->>D: el.style[key] = пусто
        end
    end
```

## Ссылки на исходный код
- Патчинг классов: [`packages/runtime-dom/src/modules/class.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/class.ts)
- Патчинг стилей: [`packages/runtime-dom/src/modules/style.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/modules/style.ts)
- Нормализация: [`packages/shared/src/normalizeProp.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/shared/src/normalizeProp.ts)

## Разбор реализации (Code Deep Dive)

### 1. Обработка Классов (patchClass)

На уровне компилятора (`@vue/compiler-core`) сложные биндинги вроде `:class="{ active: true, 'text-red': true }"` нормализуются в единую строку: `"active text-red"`. В `runtime-dom` приходит уже готовая строка.

```typescript
// packages/runtime-dom/src/modules/class.ts

export function patchClass(el: Element, value: string | null, isSVG: boolean) {
  // Переход от null/undefined к пустой строке
  const transitionClasses = (el as any)._vtc
  if (transitionClasses) {
    value = (
      value ? [value, ...transitionClasses] : [...transitionClasses]
    ).join(' ')
  }
  if (value == null) {
    el.removeAttribute('class')
  } else if (isSVG) {
    el.setAttribute('class', value)
  } else {
    // ВАЖНО: Прямое присвоение className - самый быстрый путь
    el.className = value
  }
}
```

**Оптимизация className:**
Изменение `el.className` — это микро-оптимизация, которая дает существенный прирост производительности по сравнению с `el.classList.add/remove` или `el.setAttribute('class', value)`. Единственное исключение — SVG-элементы, свойство `className` которых возвращает объект `SVGAnimatedString`, поэтому для них приходится использовать медленный `setAttribute`.

### 2. Обработка Стилей (patchStyle)

Для стилей Vue манипулирует объектом `el.style`.

```typescript
// packages/runtime-dom/src/modules/style.ts

export function patchStyle(el: Element, prev: any, next: any) {
  const style = (el as HTMLElement).style
  const isCssString = isString(next)

  if (next && !isCssString) {
    // 1. Установка новых свойств
    for (const key in next) {
      setStyle(style, key, next[key])
    }
    // 2. Удаление старых свойств
    if (prev && !isString(prev)) {
      for (const key in prev) {
        if (next[key] == null) {
          setStyle(style, key, '')
        }
      }
    }
  } else {
    // ... логика для строковых стилей
  }
}

function setStyle(style: CSSStyleDeclaration, name: string, val: string | string[]) {
  if (Array.isArray(val)) {
    // Поддержка фоллбеков: { display: ['-webkit-box', 'flex'] }
    val.forEach(v => setStyle(style, name, v))
  } else {
    if (val == null) val = ''
    if (name.startsWith('--')) {
      // Нативная установка кастомных CSS свойств (переменных)
      style.setProperty(name, val)
    } else {
      // Установка обычных стилей
      const prefixed = autoPrefix(style, name)
      if (importantRE.test(val)) {
        // Поддержка !important
        style.setProperty(
          hyphenate(prefixed),
          val.replace(importantRE, ''),
          'important'
        )
      } else {
        style[prefixed as any] = val
      }
    }
  }
}
```

## Оптимизации и Edge Cases (Подводные камни)

1. **Auto-Prefixing (Автоматическое префиксирование)**:
   Функция `autoPrefix` кэширует результаты проверок префиксов. Она проверяет наличие свойства (например, `transform`) в объекте стилей пустого `div`. Если его нет, она пробует `webkitTransform`, `MozTransform` и т.д. Если префикс найден, он кэшируется в памяти браузера, чтобы при следующих рендерах больше не вызывать проверку. Это избавляет от необходимости использовать Autoprefixer в runtime.
2. **CSS Custom Properties (CSS-переменные)**:
   Присвоение стилей через свойства объекта (например, `el.style.backgroundColor = 'red'`) работает быстрее, но этот способ не работает для CSS-переменных (`--color-primary`). Для переменных Vue вынужден использовать более тяжелый метод `style.setProperty('--var', value)`.
3. **Поддержка массивов (Fallbacks)**:
   Специальная обработка массивов значений `display: ['-webkit-box', '-ms-flexbox', 'flex']`. Vue будет применять их последовательно; браузер проигнорирует неизвестные ему значения, оставив последнее валидное (например, `flex` для современных браузеров).
4. **Интеграция с Transition**: Объект `_vtc` (Vue Transition Classes) хранит классы анимации, накладываемые компонентом `<transition>`. `patchClass` знает об этом внутреннем контракте и объединяет классы пользователя с классами анимации ядра, чтобы они не затерли друг друга в момент патчинга.

## Связанное

- [[Rendering Mechanism]] — канон темы
