import unittest

from travel_summaries import expand_summaries


def query(code):
    return f'```dataviewjs\nconst folder = dv.current().file.folder;\n{code}\n```'


DAYS = 'const days = dv.pages(folder).where(page => typeof page.day === "number");\n'
READY = 'const ready = days.where(page => page.is_ready === true); const required = ["booking_status"];'


class TravelSummariesTest(unittest.TestCase):
    def test_route_days_are_sorted_and_scoped_with_escaped_table_links(self):
        notes = {
            'Trip/Plan.md': query(DAYS + READY + 'const modeLabels = {};'),
            'Trip/End.md': '---\nday: 2\ntitle: 🛬 Домой: поезд\nmode: transit\nis_ready: true\ndate: 2027-01-02\n---',
            'Trip/Start.md': '---\nday: 1\nmode: transit\nis_ready: "true"\ndate: "2027-01-01"\n---',
            'Other/Day.md': '---\nday: 3\nis_ready: true\n---',
            'Trip/Example.md': '---\nday: false\nis_ready: false\n---',
        }
        plan = expand_summaries(notes)['Trip/Plan.md']
        self.assertIn('**1 из 2 дней готовы (50%)**', plan)
        self.assertIn('| 🛫 Транзит | 2 | 1 |', plan)
        self.assertLess(plan.index('01.01'), plan.index('02.01'))
        self.assertIn(r'[[Trip/End\|🛬 Домой: поезд]]', plan)
        self.assertIn(r'| is_ready не boolean | [[Trip/Start\|Start]] |', plan)
        self.assertIn(r'| 1 | booking_status | [[Trip/Start\|Start]] |', plan)
        self.assertNotIn('Other', plan)
        self.assertIn('dataviewjs', notes['Trip/Plan.md'])
        plan.encode('utf8')

    def test_short_route_and_logistics_use_distinct_fields(self):
        logistics = 'page.content_ready === true; page.logistics_validated === true; page.booking_status === "booked"'
        notes = {
            'Plan.md': query(DAYS + READY) + '\n\n' + query(DAYS + logistics),
            'Day.md': '---\nday: 1\nis_ready: false\ncontent_ready: true\nbooking_status: booked\n---',
        }
        plan = expand_summaries(notes)['Plan.md']
        self.assertIn('отмечено готовыми 0 из 1 дней', plan)
        self.assertIn(r'| [[Day\|Day]] | date |', plan)
        self.assertIn('Дневники · **1/1** · Логистика подтверждена · **0/1** · Брони · **1/1**', plan)

    def test_pending_tasks_ignore_code_and_do_not_recursively_count_generated_lists(self):
        tasks = query('dv.pages(folder).where(page => page.file.name === "Check").file.tasks; dv.taskList(tasks);')
        summary = query('dv.page(folder + "/Pack"); dv.current().file.tasks; dv.table(["Чек-лист"], progress);')
        notes = {
            'T/Check.md': tasks + '\n' + summary + '\n- [X] Done\n  - [ ] Buy\n```example\n- [ ] Sample\n```',
            'T/Pack.md': '- [x] Bag',
            'Other/Check.md': '- [ ] Other task',
        }
        result = expand_summaries(notes)
        text = result['T/Check.md']
        self.assertIn('**1 из 2 задач выполнено (50%)**', text)
        self.assertIn('#### Открытые задачи\n\n- [ ] Buy', text)
        self.assertIn(r'| [[T/Check\|Check]] | 1 | 2 |', text)
        self.assertIn(r'| [[T/Pack\|Pack]] | 1 | 1 |', text)
        self.assertEqual(text.count('Sample'), 1)
        self.assertNotIn('Other task', text)
        self.assertEqual(expand_summaries(result), result)

    def test_unrecognized_queries_and_examples_are_inert(self):
        example = '````markdown\n' + query(DAYS + READY) + '\n````'
        notes = {'x.md': example + '\n' + query('dv.paragraph("unknown");')}
        self.assertEqual(expand_summaries(notes), notes)


if __name__ == '__main__':
    unittest.main()
