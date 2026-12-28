# string, number и boolean на границе формы

Сумма из поля ввода и сумма в расчёте могут выглядеть одинаково в консоли. Однако `'20' + 1` даёт строку `'201'`. Если модель ожидает число, проверяйте значение до записи в неё. Аннотация TypeScript не выполняет преобразование.

Примитивные типы JavaScript также адаптированы к системе типов TypeScript, поэтому `string`, `number`, `boolean` также могут использоваться в качестве аннотаций типов:

```ts
let num: number;
let str: string;
let bool: boolean;

num = 123;
num = 123.456;
// @ts-expect-error тип правой части несовместим с переменной
num = '123';

str = '123';
// @ts-expect-error тип правой части несовместим с переменной
str = 123;

bool = true;
bool = false;
// @ts-expect-error тип правой части несовместим с переменной
bool = 'false';
```

## Из элементов формы в состояние

```ts
function readSettings(count: HTMLInputElement, alerts: HTMLInputElement) {
  const quantity = count.valueAsNumber
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return null
  return { quantity, notify: alerts.checked }
}
```

Для `input type="number"` результат `valueAsNumber` имеет тип `number` даже при значении `NaN`. Проверка целого числа отклонит и этот случай. Для флажка `checked` возвращает состояние, тогда как `value` хранит строковое значение поля. Выведенный тип результата при `strictNullChecks` — объект с `quantity: number` и `notify: boolean` либо `null`. Обработайте отсутствие результата перед использованием.

[[Базовые типы]] · [[Narrowing]] · [[Формы и элементы ввода]]
