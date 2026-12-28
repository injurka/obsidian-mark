# Reactive State · граф зависимостей прогресса

Читатель вернулся с 80-й страницы на 20-ю. Подпись текущей страницы изменилась, а процент уже прочитанного остался прежним. Реактивная модель позволяет описать, какие входы нужны каждому вычислению.

```mermaid
flowchart LR
  R["resumePage"] --> C["Текущая страница"]
  F["furthestPage"] --> P["Процент прочитанного"]
  T["pageCount"] --> P
  P --> L["Подпись прогресса"]
```

## Явные входы и вычисляемое значение во Vue

```ts
import { computed, ref, watch } from "vue";

const resumePage = ref(80);
const furthestPage = ref(80);
const pageCount = ref(100);
const percent = computed(() =>
  pageCount.value > 0
    ? Math.round(100 * furthestPage.value / pageCount.value)
    : null
);

const stop = watch(percent, value => console.log("Прочитано", value));

function turnTo(page: number) {
  if (!Number.isInteger(page) || page < 1 || page > pageCount.value) return;
  resumePage.value = page;
  furthestPage.value = Math.max(furthestPage.value, page);
}
```

`turnTo(20)` обновит место продолжения. Максимум равен 80, значение `percent.value` останется 80, наблюдатель процента не получит новое число. После `turnTo(90)` результат станет 90. Наблюдатели Vue по умолчанию группируют синхронные изменения, поэтому для проверки их вызовов дождитесь `nextTick()`.

## Что оставить за пределами вычисления

`computed` рассчитывает производное значение. Делать сетевую запись при каждом его чтении нельзя. Наблюдение за округлённым процентом также способно пропустить перелистывание. Для сохранения каждого значимого действия используйте команду и [[Sync Queue]]. Наблюдателю оставьте побочный эффект, для которого достаточно последнего значения.

Для эффекта, созданного вне жизненного цикла компонента, вызовите `stop()` при закрытии книги. Затем измените прогресс и убедитесь, что старый наблюдатель не реагирует.

[[README - Данные и состояние]] · [[Signals]] · [[Derived State]] · [Vue о computed и watch](https://vuejs.org/api/reactivity-core.html)
