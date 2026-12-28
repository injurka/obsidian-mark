# Component API Design · контракт компонента

В читалке есть переключатель «Показывать заметки». На странице книги состояние хранится в URL, в предварительном просмотре достаточно локального значения. API должен показывать, кто владеет состоянием и когда происходит изменение.

## Один владелец значения

```tsx
import { useState } from "react";

type ToggleProps = { label: string } & (
  | { checked: boolean; onCheckedChange: (value: boolean) => void; defaultChecked?: never }
  | { defaultChecked?: boolean; onCheckedChange?: (value: boolean) => void; checked?: never }
);

export function Toggle(props: ToggleProps) {
  const [local, setLocal] = useState(props.defaultChecked ?? false);
  return (
    <label>
      <input type="checkbox" checked={props.checked ?? local}
        onChange={event => {
          const value = event.currentTarget.checked;
          if (props.checked === undefined) setLocal(value);
          props.onCheckedChange?.(value);
        }} />
      {props.label}
    </label>
  );
}
```

В управляемом режиме `checked` приходит от родителя. Если родитель отклонит изменение, галочка сохранит исходное значение. В локальном режиме `defaultChecked` задаёт начальное значение только при создании экземпляра. Тип исключает одновременную передачу обоих значений. Для простого компонента допустимо поддерживать только один режим.

## Как подобрать форму API

- Передавайте ровно те данные, которые нужны отображению. Например, `title` и `coverUrl` защищают карточку от изменений сетевого DTO. Если свойства образуют единое значение предметной области, уместен небольшой объект.
- Для нативной обёртки `onChange` может передавать исходное событие. У `onCheckedChange` контракт другой, потребитель получает готовое логическое значение.
- **Compound components** подходят для согласованного набора частей, например `Select.Trigger` и `Select.Content` с общей моделью выбора. Проверяйте работу при перестановке частей и отсутствие обязательного родителя.
- **Headless UI** отделяет поведение и управление фокусом от оформления. Доступность итогового компонента по-прежнему зависит от подписей, контраста и клавиатурного сценария приложения.

## Проверка контракта

Пройдите до переключателя клавишей Tab и нажмите пробел. Проверьте ровно один вызов с ожидаемым значением, отклонение родителем и отдельный сценарий с локальным состоянием. При навигации «Назад» управляемый переключатель должен восстановиться из URL.

[[State Ownership]] · [[Atomic Design и Design System]] · [[Component Diagram|Границы компонентов приложения]] · [React о владении состоянием](https://react.dev/learn/sharing-state-between-components) · [Рекомендации W3C по проверке доступности](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/)
