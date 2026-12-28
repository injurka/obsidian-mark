# Console API и наблюдение за состоянием

Когда запрос повторяется, лог «готово» не показывает, к какому действию относится результат. Дайте операции имя и выведите те поля, по которым можно сопоставить начало и конец.

```js
const prices = [{ id: 28, cents: 490000 }, { id: 35, cents: 80000 }]
console.groupCollapsed('Каталог · версия 2')
try {
  console.table(prices, ['id', 'cents'])
  console.assert(prices.every(p => p.cents >= 0), 'Отрицательная цена')
} finally {
  console.groupEnd()
}
```

`console.assert` в браузере сообщает о ложном условии и не заменяет проверку с исключением. Для времени одной операции полезна пара `console.time(label)` и `console.timeEnd(label)` с уникальной меткой. Для выяснения причины задержки откройте [[Performance Tab]]. Пример сопоставления двух ответов и одной версии результата есть в [[Console Tab]].

## Цвета в терминале с поддержкой ANSI

```ts
const blue = '\x1B[34m'
const green = '\x1B[32m'
const yellow = '\x1B[33m'
const reset = '\x1B[0m'

console.log(`${blue}🔌 Настроен прокси API${reset}`)
console.log(`| ${green}Path${reset} | ${yellow}Target${reset} |`)
console.log(`| ${green}paddedKey${reset} | ${yellow}paddedTarget${reset} |`)
```

## Группа событий в браузере

```ts
export function logEvent(log: string, type?: unknown, msg?: unknown) {
  const eventStyle = 'color: #9400D3; font-weight: bold;'

  console.groupCollapsed(`%c${log}`, eventStyle, msg === undefined ? '' : type)
  console.log(msg === undefined ? type : msg)
  console.groupEnd()
}
```

При `msg = 0` или `msg = false` важно сохранить сам результат. Подстановка через логическое ИЛИ скрыла бы значение. Строка `%c` и стиль CSS относятся к консоли браузера. Поддержка управляющих последовательностей в терминале зависит от окружения.

## Источники
- #### [mdn](https://developer.mozilla.org/ru/docs/Web/API/console)
