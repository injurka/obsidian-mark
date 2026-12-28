# Type Guards — проверки, которые сужают тип

Проверка типа выполняется в JavaScript и одновременно даёт компилятору основание уточнить тип на конкретной ветке. Удобный пример — поиск элемента по селектору. При `strictNullChecks` результат `document.querySelector('#stage')` имеет тип `Element | null`.

```ts
const stage = document.querySelector('#stage')

if (stage instanceof HTMLElement) {
  stage.addEventListener('click', event => {
    console.log(event.clientX, event.clientY)
  })
}
```

Если элемента нет или селектор нашёл узел другого вида, обработчик не зарегистрируется. Для обязательного узла уместнее сразу сообщить об ошибке через [[Assertion Functions]]. Утверждение `as HTMLElement` скрыло бы отсутствие узла от компилятора. См. [[Type Assertions]].

## Какую проверку выбрать

- Для примитивов и неизвестного ввода пригодятся [[typeof guard]], [[unknown]] и явная проверка `null`.
- Для объекта с общим признаком варианта начни с [[Discriminated Unions]] и [[Exhaustiveness Checking]].
- При проверке наличия свойства учитывай, что [[in operator]] видит и цепочку прототипов.
- Если одна проверка нужна в нескольких местах, см. [[User Defined Type Predicates]] и [[Неполные и небезопасные проверки]].

## Общие и специфические методы

Представим два класса, `Bird` и `Fish`, в обоих из которых реализован метод `voice`. Кроме этого, в классе `Bird` реализован метод `fly`, а в классе `Fish` — метод `swim`. Далее представим функцию с единственным параметром, принадлежащим к объединению типов `Bird` и `Fish`. В теле этой функции без труда получится выполнить операцию вызова метода `voice` у её параметра, так как этот метод объявлен и в типе `Bird`, и в типе `Fish`. Но при попытке вызвать метод `fly` или `swim` возникает ошибка, так как эти методы не являются общими для обоих типов. Компилятор попросту находится в подвешенном состоянии и не способен самостоятельно определиться.

```ts
class Bird {
  public fly(): void {}
  public voice(): void {}
}

class Fish {
  public swim(): void {}
  public voice(): void {}
}

function move(animal: Bird | Fish): void {
  animal.voice(); // Ok

  if ('fly' in animal) animal.fly()
  else animal.swim()
}
```

Для того, чтобы облегчить работу компилятору, _TypeScript_ предлагает процесс сужения множества типов, составляющих тип `Union`, до заданного диапазона, а затем закрепляет его за конкретной областью видимости в коде. Но, прежде чем диапазон типов будет вычислен и ассоциирован с областью, разработчику необходимо составить условия, включающие в себя признаки, недвусмысленно указывающие на принадлежность к нужным типам.

Из-за того, что анализ происходит на основе логических выражений, область, за которой закрепляется суженый диапазон типов, ограничивается областью, выполняемой при истинности условия.

Стоит заметить, что от признаков, участвующих в условии, зависит место, в котором может находиться выражение, а от типов, составляющих множество типа `Union`, зависит способ составления логического условия.

---

## Сужение диапазона множества типов на основе типа данных
При необходимости составления условия, в основе которого лежат допустимые с точки зрения _JavaScript_ типы, прибегают к помощи уже знакомых операторов `typeof` и `instanceof`.

К помощи оператора `typeof` прибегают тогда, когда хотят установить принадлежность к типам `number`, `string`, `boolean`, `object`, `function`, `symbol` или `undefined`. Если значение принадлежит к производному от объекта типу, то установить его принадлежность к типу, определяемого классом и находящегося в иерархии наследования, можно при помощи оператора `instanceof`.

Как уже было сказано, с помощью операторов `typeof` и `instanceof` составляется условие, по которому компилятор может вычислить, к какому конкретно типу или диапазону будет относиться значение в определяемой условием области.

> Пример для оператора typeof
```ts
type ParamType =
  | number
  | string
  | boolean
  | object
  | Function
  | symbol
  | undefined;

function identifier(param: ParamType): void {
  param; // param: number | string | boolean | object | Function | symbol | undefined

  if (typeof param === 'number') {
    param; // param: number
  } else if (typeof param === 'string') {
    param; // param: string
  } else if (typeof param === 'boolean') {
    param; // param: boolean
  } else if (typeof param === 'object') {
    param; // param: object
  } else if (typeof param === 'function') {
    param; // param: Function
  } else if (typeof param === 'symbol') {
    param; // param: symbol
  } else if (typeof param === 'undefined') {
    param; // param: undefined
  }

  param; // param: number | string | boolean | object | Function | symbol | undefined
}
```

> Пример для оператора instanceof
```ts
class Animal {
  constructor(public type: string) {}
}

class Bird extends Animal {}
class Fish extends Animal {}
class Insect extends Animal {}

function f(param: Animal | Bird | Fish | Insect): void {
  param; // param: Animal | Bird | Fish | Insect

  if (param instanceof Bird) {
    param; // param: Bird
  } else if (param instanceof Fish) {
    param; // param: Fish
  } else if (param instanceof Insect) {
    param; // param: Insect
  }

  param; // param: Animal | Bird | Fish | Insect
}
```

Если значение принадлежит к типу `Union`, а выражение состоит из двух операторов, `if` и `else`, значение, находящееся в операторе `else`, будет принадлежать к диапазону типов, не участвующих в условии `if`.

> Пример для оператора typeof
```ts
function f0(param: number | string | boolean): void {
  param; // param: number | string | boolean

  if (
    typeof param === 'number' ||
    typeof param === 'string'
  ) {
    param; // param: number | string
  } else {
    param; // param: boolean
  }

  param; // param: number | string | boolean
}

function f1(param: number | string | boolean): void {
  param; // param: number | string | boolean

  if (typeof param === 'number') {
    param; // param: number
  } else {
    param; // param: string | boolean
  }

  param; // param: number | string | boolean
}
```

> Пример для оператора instanceof
```ts
class Animal {
  constructor(public type: string) {}
}

class Bird extends Animal {}
class Fish extends Animal {}
class Insect extends Animal {}
class Bug extends Insect {}

function f0(param: Bird | Fish | Insect): void {
  param; // param: Bird | Fish | Insect

  if (param instanceof Bird) {
    param; // param: Bird
  } else if (param instanceof Fish) {
    param; // param: Fish
  } else {
    param; // param: Insect
  }

  param; // param: Bird | Fish | Insect
}

function f1(
  param: Animal | Bird | Fish | Insect | Bug
): void {
  param; // param: Animal | Bird | Fish | Insect | Bug
  if (param instanceof Bird) {
    param; // param: Bird
  } else if (param instanceof Fish) {
    param; // param: Fish
  } else {
    param; // param: Animal | Insect | Bug
  }

  param; // param: Animal | Bird | Fish | Insect | Bug
}
```

Кроме того, условия можно поместить в тернарный оператор. В этом случае область, на которую распространяется сужение диапазона типов, ограничивается областью, содержащей условное выражение.

Представьте функцию, которой в качестве единственного аргумента можно передать как значение, принадлежащее к типу `T`, так и функциональное выражение, возвращающее значение, принадлежащее к типу `T`. Для того чтобы было проще работать со значением параметра, его нужно сохранить в локальную переменную, принадлежащую к типу `T`. Но прежде компилятору нужно помочь конкретизировать тип данных, к которому принадлежит значение.

Условие, как и раньше, можно было бы поместить в конструкцию `if`/`else`, но в таких случаях больше подходит тернарный условный оператор. Создав условие, в котором значение проверяется на принадлежность к типу, отличному от типа `T`, разработчик укажет компилятору, что при выполнении условия тип параметра будет ограничен типом `Function`, тем самым создав возможность вызвать параметр как функцию. Иначе значение, хранимое в параметре, принадлежит к типу `T`.

> Пример для оператора typeof
```ts
function f(param: string | (() => string)): void {
  param; // param: string | (() => string)

  let value: string =
    typeof param !== 'string' ? param() : param;

  param; // param: string | (() => string)
}
```

> Пример для оператора instanceof
```ts
class Animal {
  constructor(public type: string = 'type') {}
}

function identifier(param: Animal | (() => Animal)): void {
  param; // param: Animal | (() => Animal)

  let value: Animal = !(param instanceof Animal)
    ? param()
    : param;

  param; // param: Animal | (() => Animal)
}
```

## Сужение внутри switch

Проверка `switch (typeof value)` позволяет обрабатывать типы по веткам. При возврате из каждой ветки остаток объединения может сузиться до `never`.

```ts
function format(value: string | number) {
  switch (typeof value) {
    case 'string': return value.trim()
    case 'number': return value.toFixed(2)
  }
}
```

## Сужение диапазона множества типов на основе признаков, присущих типу Tagged Union

Помимо определения принадлежности к единичному типу, диапазон типов, составляющих тип `Union`, можно сузить по признакам, характерным для типа `Tagged Union`.

Условия, составленные на основе идентификаторов варианта, можно использовать во всех условных операторах, включая `switch`.

> Пример для оператора if/else
```ts
enum AnimalTypes {
  Animal = 'animal',
  Bird = 'bird',
  Fish = 'fish',
}

class Animal {
  readonly type: AnimalTypes = AnimalTypes.Animal;
}

class Bird extends Animal {
  readonly type: AnimalTypes.Bird = AnimalTypes.Bird;

  public fly(): void {}
}

class Fish extends Animal {
  readonly type: AnimalTypes.Fish = AnimalTypes.Fish;

  public swim(): void {}
}

function move(param: Bird | Fish): void {
  param; // param: Bird | Fish

  if (param.type === AnimalTypes.Bird) {
    param.fly();
  } else {
    param.swim();
  }

  param; // param: Bird | Fish
}
```

Тот же выбор можно выразить через тернарный оператор. В этом примере достаточно общего литерального поля `type`.

```ts
type Bird = { type: 'bird'; fly(): void }
type Fish = { type: 'fish'; swim(): void }

function move(param: Bird | Fish) {
  return param.type === 'bird' ? param.fly() : param.swim()
}
```

> Пример для оператора switch
```ts
enum AnimalTypes {
  Animal = 'animal',
  Bird = 'bird',
  Fish = 'fish',
}

class Animal {
  readonly type: AnimalTypes = AnimalTypes.Animal;
}

class Bird extends Animal {
  readonly type: AnimalTypes.Bird = AnimalTypes.Bird;

  public fly(): void {}
}

class Fish extends Animal {
  readonly type: AnimalTypes.Fish = AnimalTypes.Fish;

  public swim(): void {}
}

function move(param: Bird | Fish): void {
  param; // param: Bird | Fish

  switch (param.type) {
    case AnimalTypes.Bird:
      param.fly(); // Ok
      break;

    case AnimalTypes.Fish:
      param.swim(); // Ok
      break;
  }

  param; // param: Bird | Fish
}
```

В случаях, когда множество типа `Union` составляют тип `null` и/или `undefined`, а также только один конкретный тип, выводу типов будет достаточно условия, подтверждающего существование значения, отличного от `null` и/или `undefined`. Это очень распространенный случай при активной опции `--strictNullChecks`. Условие, с помощью которого вывод типов сможет установить принадлежность значения к типам, отличным от `null` и/или `undefined`, может использоваться совместно с любыми условными операторами.

> Пример с оператором if/else
```ts
function f(param: number | null | undefined): void {
  param; // param: number | null | undefined

  if (param !== null && param !== undefined) {
    param; // param: number
  }

  // or

  if (param) {
    param; // Param: number
  }

  param; // param: number | null | undefined
}
```

> Пример с тернарным оператором (?:), оператором нулевого слияния (??, nullish coalescing) и логическим "или" (||)
```ts
function f(param: number | null | undefined): void {
  param; // param: number | null | undefined

  var value: number = param ? param : 0;
  var value: number = param ?? 0;
  var value: number = param || 0;

  param; // param: number | null | undefined
}
```

> Пример с оператором switch
```ts
function identifier(
  param: number | null | undefined
): void {
  param; // param: number | null | undefined

  switch (param) {
    case null:
      param; // param: null
      break;

    case undefined:
      param; // param: undefined
      break;

    default: {
      param; // param: number
    }
  }

  param; // param: number | null | undefined
}
```

Кроме этого, при активной опции `--strictNullChecks`, в случаях со значением, принадлежащим к объектному типу, вывод типов может заменить оператор `Not-Null Not-Undefined`. Для этого нужно составить условие, содержащее проверку обращения к членам, в случае отсутствия которых может возникнуть ошибка.

> Пример с Not-Null Not-Undefined (с учетом активной опции --strictNullChecks)
```ts
class Ability {
  public fly(): void {}
}

class Bird {
  public ability: Ability | null = new Ability();
}

function move(animal: Bird | null | undefined): void {
  // @ts-expect-error Не проверено наличие animal
  animal.ability; // Error, Object is possibly 'null' or 'undefined'
  animal!.ability; // Ok
  // @ts-expect-error Поле ability всё ещё может быть null
  animal!.ability.fly(); // Error, Object is possibly 'null' or 'undefined'
  animal!.ability!.fly(); // Ok
}
```

> Пример с защитником типа (с учетом активной опции --strictNullChecks)
```ts
class Ability {
  public fly(): void {}
}

class Bird {
  public ability: Ability | null = new Ability();
}

function move(animal: Bird | null | undefined): void {
  if (animal && animal.ability) {
    animal.ability.fly(); // Ok
  }

  // или с помощью оператора optional chaining
  if (animal?.ability) {
    animal.ability.fly(); // Ok
  }
}
```

--- 

## Сужение диапазона множества типов на основе доступных членов объекта

Сужение диапазона типов также возможно на основе доступных (`public`) членов, присущих типам, составляющим диапазон (`Union`). Сделать это можно с помощью оператора `in`.

```ts
class A {
  public a: number = 10;
}
class B {
  public b: string = 'text';
}
class C extends A {}

function f0(p: A | B) {
  if ('a' in p) {
    return p.a; // p: A
  }

  return p.b; // p: B
}

function f1(p: B | C) {
  if ('a' in p) {
    return p.a; // p: C
  }

  return p.b; // p: B
}
```

---

## Сужение диапазона множества типов на основе функции, определенной пользователем

Для повторного использования проверку можно вынести в функцию. Предикат `value is T` сообщает, как сузить тип аргумента при истинном результате. Доказательство остаётся на разработчике. Для корректного предиката важны обе ветки, поскольку при `false` TypeScript может исключить тип `T` из объединения.

```ts
type Bird = { kind: 'bird'; fly(): void }
type Fish = { kind: 'fish'; swim(): void }

function isBird(animal: Bird | Fish): animal is Bird {
  return animal.kind === 'bird'
}

function move(animal: Bird | Fish) {
  if (isBird(animal)) animal.fly()
  else animal.swim()
}

const isFish = (animal: Bird | Fish): animal is Fish =>
  animal.kind === 'fish'
```

У метода можно сузить тип самого экземпляра через `this is`.

```ts
class Selection {
  current?: string

  hasSelection(): this is this & { current: string } {
    return typeof this.current === 'string'
  }
}

function label(selection: Selection) {
  return selection.hasSelection() ? selection.current.toUpperCase() : 'Нет выбора'
}
```

Условие, на основании которого разработчик определяет принадлежность одного из параметров к конкретному типу данных, не ограничено никакими конкретными правилами. Исходя из результата выполнения условия `true` или `false`, вывод типов сможет установить принадлежность указанного параметра к указанному типу данных.

```ts
class Animal {}
class Bird extends Animal {
  public fly(): void {}
}

class Fish extends Animal {
  public swim(): void {}
}

class Insect extends Animal {
  public crawl(): void {}
}

class AnimalValidator {
  public static isBird(animal: Animal): animal is Bird {
    return animal instanceof Bird;
  }

  public static isFish(animal: Animal): animal is Fish {
    return (animal as Fish).swim !== undefined;
  }

  public static isInsect(animal: Animal): animal is Insect {
    let isAnimalIsNotUndefinedValid: boolean =
      animal !== undefined;
    let isInsectValid: boolean = animal instanceof Insect;

    return isAnimalIsNotUndefinedValid && isInsectValid;
  }
}

function move(animal: Animal): void {
  if (AnimalValidator.isBird(animal)) {
    animal.fly();
  } else if (AnimalValidator.isFish(animal)) {
    animal.swim();
  } else if (AnimalValidator.isInsect(animal)) {
    animal.crawl();
  }
}
```

Если проверки охватывают все допустимые варианты объединения, в последней недостижимой ветке остаётся тип [[never]].

```ts
class Animal {
  constructor(public type: string) {}
}

class Bird extends Animal {}
class Fish extends Animal {}

function move(animal: Bird | Fish): void {
  if (animal instanceof Bird) {
    animal; // animal: Bird
  } else if (animal instanceof Fish) {
    animal; // animal: Fish
  } else {
    animal; // animal: never
  }
}
```




## Полезные ссылки
- #### [scriptdev](https://scriptdev.ru/guide/036/)
- [Сужение типов в TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)