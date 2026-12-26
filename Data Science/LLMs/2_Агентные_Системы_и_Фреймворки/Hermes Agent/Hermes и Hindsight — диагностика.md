---
tags:
  - ai/agents
  - ai/hermes
---

[[LLMs]] · [[Hermes, Hindsight и Codex — карта курса|Карта курса]]

# Hermes и Hindsight — диагностика

## Сначала локализуй проблему

| Симптом | Первый шаг | Куда идти затем |
|---|---|---|
| В Desktop нет графа в меню | Проверить загрузку клиентской части | [[Hermes Desktop — плагины и граф задач]] |
| В окне 404 Plugin not found | Сравнить профиль окна и установку плагина | [[Hermes Desktop — плагины и граф задач#Разбор ошибки 404]] |
| HTTP 200, но граф пуст | Выбрать All, доску и снять поиск | Сравнить число узлов с базой |
| Задачи не начинают работу | Различить todo, ready и blocked | [[Hermes Kanban — от карточки до результата]] |
| Агент не помнит прошлый чат | Проверить проект, документ и Recall | [[Практикум — проверка общей памяти]] |
| Вчерашняя информация на странице | Проверить время генерации и свежий Recall | [[Hindsight — экскурсия по панели]] |
| Ошибка после обновления | Сравнить версии и локальные доработки | [[Hermes и Hindsight — регламент и шаблоны]] |

## Состояние служб

Команды ниже предназначены для чтения на локальной машине. Не отправляй полные журналы в общий чат.

```bash
systemctl --user is-active hermes-gateway
systemctl --user is-active hindsight-projects.timer
systemctl --user list-timers hindsight-projects.timer
systemctl --user show hindsight-projects.service -p Result -p ExecMainStatus
curl -fsS http://127.0.0.1:8888/health
hermes -p swarm-pumper memory status
```

Служба проверки запускается по таймеру и завершается. Поэтому неактивная между вызовами одноразовая служба с успешным последним результатом ожидаема. Если таймер активен, а файл отчёта давно не менялся, посмотри последние события через `journalctl --user -u hindsight-projects.service -n 15 --no-pager`.

## Проверка свежести банка

```bash
python3 - <<'PY'
import json
from pathlib import Path
p = Path.home() / '.hindsight/swarm-status.json'
s = json.loads(p.read_text())
print('Проверено', s.get('checked'))
print('Число замечаний', len(s.get('issues', [])))
print('Последний отчёт', s['banks'].get('world-alert'))
PY
```

Файл показывает прошлое наблюдение таймера. Для текущих данных обратись к API. Команда ниже читает только счётчики банка без текстов документов.

```bash
python3 - <<'PY'
import json, urllib.request
url = 'http://127.0.0.1:8888/v1/default/banks/world-alert/stats'
with urllib.request.urlopen(url, timeout=10) as response:
    stats = json.load(response)
for key in ('total_documents', 'total_nodes', 'last_memory_write_at',
            'pending_operations', 'failed_operations', 'failed_consolidation'):
    print(key, stats.get(key))
PY
```

Сравни две выборки до и после нового завершённого хода. `last_memory_write_at` и `checked` отвечают на разные вопросы. Нулевая очередь может означать как завершение обработки, так и отсутствие поступившего текста. Один активный исполнитель не обязан создавать новый документ каждую минуту. Если время хранится в UTC, приведи обе отметки к одному часовому поясу.

## Снимок очереди без записи

```bash
python3 - <<'PY'
from pathlib import Path
import sqlite3
p = Path.home() / '.hermes/kanban/boards/world-alert-app/kanban.db'
with sqlite3.connect(p.as_uri() + '?mode=ro', uri=True, timeout=3) as db:
    for row in db.execute('SELECT status, count(*) FROM tasks GROUP BY status'):
        print(*row)
    sql = """SELECT model_override, reasoning_effort, count(*)
             FROM tasks WHERE status IN ('todo','ready')
             GROUP BY model_override, reasoning_effort"""
    for row in db.execute(sql):
        print(*row)
    for row in db.execute("SELECT id, worker_pid, last_heartbeat_at FROM tasks WHERE status='running'"):
        print(*row)
PY
```

Режим `mode=ro` исключает изменение задач этой командой и создание пустой БД по ошибочному пути. Выборка включает архив в первой группе. Интерфейс может скрывать его. Если PID виден, сверяй его со временем запуска и последним сигналом. Процесс может смениться, а PID использоваться повторно.

## Когда остановиться

Не сбрасывай состояние running, не удаляй базу и не перезапускай Gateway ради проверки гипотезы об ошибке интерфейса. Запиши время, имя профиля, банк, код ошибки и минимальный пример. Дальше проверяй тот участок, где наблюдения впервые разошлись.

---

← [[Агенты — экономия токенов и проверки|Агенты — экономия токенов и проверки]]

Далее → [[Hermes и Hindsight — регламент и шаблоны|Hermes и Hindsight — регламент и шаблоны]]
