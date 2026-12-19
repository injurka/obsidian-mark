"""Cross-check local day intervals against dated transport rows. Read-only."""
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
days = {}
issues = 0
checked = 0
for path in sorted(root.glob('02 - */[0-9]*.md')):
    text = path.read_text()
    day = re.search(r'^day:\s*["\']?(\d+)', text, re.M)
    if not day:
        continue
    number = int(day[1])
    intervals = re.findall(r'^\* \*\*(\d{2}:\d{2}) - (\d{2}:\d{2})\*\*', text, re.M)
    if number in days:
        print('Повтор дня', number)
        issues += 1
    days[number] = set(intervals)
    for (_, end), (start, _) in zip(intervals, intervals[1:]):
        if start < end:
            print('Проверить пересечение или переход через полночь', number, end, start)
            issues += 1

for path in root.glob('03 - */Транспорт.md'):
    for idx, row in enumerate(path.read_text().splitlines(), 1):
        m = re.match(r'^\|\s*\*\*(\d+)\s+\(\d{2}\.\d{2}\)\*\*\s*\|[^|]*\|[^|]*\|\s*(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})\s*\|',row)
        if not m:
            continue
        checked += 1
        if (m[2], m[3]) not in days.get(int(m[1]), set()):
            print(f'Транспорт.md, строка {idx}, день {m[1]} — сверить {m[2]}–{m[3]}')
            issues += 1
print(f'Дней {len(days)}, интервалов транспорта проверено {checked}, замечаний {issues}')
if not days or not checked:
    print('Нет сопоставимых данных. Проверь формат и расписание вручную.')
    sys.exit(2)
sys.exit(int(bool(issues)))
