"""Static equivalents of the route and checklist queries used in Travel.

Only read the notes selected for export. Never evaluate JavaScript, follow a path
from a query on disk, or feed generated task lists into another summary.
"""
import json
import re
from datetime import date
from pathlib import PurePosixPath

import yaml


FENCE = re.compile(r'^(`{3,}|~{3,})([^\n`]*)\n(.*?)^\1[ \t]*\r?$', re.M | re.S)
TASK = re.compile(r'^[ \t]*(?:[-+*]|\d+[.)])[ \t]+\[([ xX])\][ \t]+(.+)$', re.M)
FRONTMATTER = re.compile(r'\A---[ \t]*\r?\n(.*?)^---[ \t]*\r?$', re.M | re.S)
REQUIRED = ('date', 'weekday', 'title', 'location', 'phase', 'accommodation', 'highlight',
            'is_ready', 'mode', 'base_city', 'transport_types', 'booking_status')
MODES = {'transit': '🛫 Транзит', 'vacation': '🌴 Отпуск', 'workation': '💻 Воркейшн',
         'island_weekend': '🐢 Островной уикенд'}


def _link(path, title=None):
    target = PurePosixPath(path).with_suffix('')
    return f'[[{target}|{title or target.name}]]'


def _table(headers, rows):
    def row(values):
        cells = [' '.join(str(v).splitlines()).replace('|', r'\|') for v in values]
        return '| ' + ' | '.join(cells) + ' |'

    return '\n'.join([row(headers), row(['---'] * len(headers)), *map(row, rows)])


def _percent(done, total):
    return int(100 * done / total + 0.5) if total else 0


def _tasks(source):
    text = FENCE.sub('', FRONTMATTER.sub('', source))
    return [(mark != ' ', text.strip()) for mark, text in TASK.findall(text)]


def _checklist(script, path, siblings):
    if 'dv.taskList(' in script:
        match = re.search(r'page\.file\.name\s*===\s*"([^"\n/]+)"', script)
        if not match:
            return
        tasks = _tasks(siblings.get(match[1], ''))
        pending = [f'- [ ] {text}' for done, text in tasks if not done]
        total = len(tasks)
        done = total - len(pending)
        noun = 'гастро- и шопинг-целей' if 'гастро- и шопинг-целей' in script else 'задач'
        heading = 'Открытые задачи'
        if 'Открытые задачи подготовки' in script:
            heading = 'Открытые задачи подготовки'
        elif 'Предстоящие кулинарные и культурные открытия' in script:
            heading = 'Предстоящие кулинарные и культурные открытия'
        progress = f'**{done} из {total} {noun} выполнено ({_percent(done, total)}%)**'
        if not pending:
            return progress
        return '\n\n'.join([progress, '#### ' + heading, '\n'.join(pending)])

    if 'file.tasks' in script and 'dv.table(["Чек-лист"' in script:
        names = re.findall(r'dv\.page\(folder\s*\+\s*"/([^"\n/]+)"\)', script)
        rows = []
        for name in [*names, path.stem]:
            if name in siblings:
                tasks = _tasks(siblings[name])
                rows.append((_link(path.parent / f'{name}.md'), sum(done for done, _ in tasks), len(tasks)))
        return _table(('Чек-лист', 'Готово', 'Всего'), rows)


def _day(source):
    match = FRONTMATTER.match(source)
    if not match:
        return
    try:
        try:
            fields = yaml.safe_load(match[1])
        except yaml.YAMLError:
            # Some legacy entries contain an unquoted colon in the title.
            fixed = re.sub(r'^title:[ \t]+([^"\'\n].*?: .*)$', lambda m: 'title: ' + json.dumps(m[1], ensure_ascii=False),
                           match[1], flags=re.M)
            fields = yaml.safe_load(fixed)
    except (yaml.YAMLError, ValueError):
        return
    if isinstance(fields, dict) and type(fields.get('day')) in (int, float):
        return fields


def _short_date(value):
    try:
        day = value if isinstance(value, date) else date.fromisoformat(str(value))
        return day.strftime('%d.%m')
    except ValueError:
        return '—'


def _route(script, path, siblings):
    days = [(path.parent / f'{name}.md', day) for name, source in siblings.items()
            if (day := _day(source))]
    days.sort(key=lambda pair: pair[1]['day'])
    total = len(days)
    if 'page.logistics_validated' in script and 'page.content_ready' in script:
        content = sum(d.get('content_ready') is True for _, d in days)
        logistics = sum(d.get('logistics_validated') is True for _, d in days)
        booked = sum(d.get('booking_status') == 'booked' for _, d in days)
        return (f'Дневники · **{content}/{total}** · Логистика подтверждена · '
                f'**{logistics}/{total}** · Брони · **{booked}/{total}**')

    if 'page.is_ready' not in script or 'booking_status' not in script:
        return
    ready = sum(d.get('is_ready') is True for _, d in days)
    missing = [(p, d['day'], key) for p, d in days for key in REQUIRED if d.get(key) is None]
    if 'modeLabels' not in script:
        parts = [f'В заметках отмечено готовыми {ready} из {total} дней']
        if missing:
            parts.append(_table(('День', 'Нет свойства'), [(_link(p), key) for p, _, key in missing]))
        return '\n\n'.join(parts)

    modes, rows, invalid = [], [], []
    for mode, label in MODES.items():
        group = [d for _, d in days if d.get('mode') == mode]
        modes.append((label, len(group), sum(d.get('is_ready') is True for d in group)))
    for p, day in days:
        flag = day.get('is_ready')
        if not isinstance(flag, bool):
            invalid.append(('is_ready не boolean', _link(p)))
        status = '✅ Готов' if flag is True else '⬜ Подготовить' if flag is False else '❗ Проверить'
        mode = str(day.get('mode') or '—')
        rows.append((day['day'], _short_date(day.get('date')), MODES.get(mode, mode),
                     _link(p, day.get('title') or f"День {day['day']}"), day.get('base_city') or '—', status))
    parts = [f'**{ready} из {total} дней готовы ({_percent(ready, total)}%)**',
             '### Сводка по режимам', _table(('Режим', 'Дней', 'Готово'), modes),
             '### Маршрутные дни', _table(('День', 'Дата', 'Режим', 'План', 'База', 'Статус'), rows)]
    if invalid or missing:
        parts.append('### Ошибки метаданных')
    if invalid:
        parts.append(_table(('Проблема', 'Файл'), invalid))
    if missing:
        parts.append(_table(('День', 'Отсутствующее поле', 'Файл'),
                            [(n, key, _link(p)) for p, n, key in missing]))
    return '\n\n'.join(parts)


def expand_summaries(notes: dict[str, str]) -> dict[str, str]:
    result = notes.copy()
    for key, source in notes.items():
        if 'dataviewjs' not in source:
            continue
        path = PurePosixPath(key)
        siblings = {p.stem: text for name, text in notes.items()
                    if (p := PurePosixPath(name)).parent == path.parent and p.suffix == '.md'}

        def replace(match):
            script = match[3]
            if match[2].strip() != 'dataviewjs' or 'dv.current().file.folder' not in script:
                return match[0]
            render = _route if 'typeof page.day' in script else _checklist
            return render(script, path, siblings) or match[0]

        result[key] = FENCE.sub(replace, source)
    return result
