import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from travel_export import Travel, public_files, public_text, verify_public


class TravelExportTest(unittest.TestCase):
    def test_only_tracked_public_files_enter_the_catalogue(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'Travel.md').write_text('Public')
            (root / 'secret.md').write_text('Untracked')
            with patch('subprocess.check_output', return_value=(
                    b'Travel.md\0PrivateDocument/passport.png\0A/privateDocuments/b.md\0'
                    b'.hidden/readme.md\0' b'00 - Checklist/note.md\0')):
                self.assertEqual(public_files(root), ['Travel.md'])

    def test_no_private_targets_or_signed_urls_in_generated_pages(self):
        raw = ('![[A/PrivateDocument/passport.jpg|photo]]\n'
               '[ticket](../PrivateDocuments/boarding.pdf)\n'
               '[order](https://example.test/booking?tripsignature=secret)\n'
               '[flight](https://example.test/order?orderId=123)\n'
               'Бронь `ABC12345`, PIN-код: **4567**\n'
               '[map](https://maps.google.com/?q=1.23456789,99.87654321)\n'
               'https://example.test/article?id=1234567890')
        text = public_text(raw)
        for word in ('passport', 'boarding', 'Private', 'secret', 'orderId', 'ABC12345', '4567**'):
            self.assertNotIn(word, text)
        self.assertIn('1.23456789,99.87654321', text)
        self.assertIn('id=1234567890', text)

    def test_travellers_are_masked_in_notes_links_and_titles(self):
        for label in ('**Пассажир:** Примеров Пётр Иванович', '*Пассажир*: Примеров Пётр',
                      'Гость: Jane Example.', 'passenger: JANE EXAMPLE', '* Jane: Вагон 1'):
            self.assertIn('•••', public_text(label))
            self.assertNotRegex(public_text(label), r'Примеров|Иванович|[Ee][Xx]|Jane')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'Поезд (Пётр).md').write_text('Поезд')
            (root / 'Travel.md').write_text('[[Поезд (Пётр)]]')
            travel = Travel(root, ['Поезд (Пётр).md', 'Travel.md'])
            self.assertNotIn('Пётр', str(travel.notes))
            self.assertIn('Поезд — маршрут.md', travel.notes)

    def test_voucher_paths_and_booking_fragments_are_private(self):
        for url in ('https://voucher.fontour.com/vto/example',
                    'https://cyhg-shop.fontour.com/user/order/example',
                    'https://example.test/flight#/booking?ticketNo=example',
                    'https://example.test/?cardId%3Dexample'):
            with self.subTest(url=url):
                self.assertEqual(public_text(f'[Voucher]({url})'), '🔒')

    def test_project_specific_links_and_gallery_collisions(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            files = ['A/Start.md', 'A/Plan.md', 'B/Plan.md', 'A/_/1.png', 'B/_/1.png', 'A/_/bus.gpx']
            for name in files:
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_text('test')
            travel = Travel(root, files)
            source = ('[[Personal Note/Travel/B/Plan\\|City]] · [[Plan]] · [[Plan#Day 1|Next]]\n'
                      '[[bus.gpx|Bus]]\n```gallery\ntitle: "Sea"\nimages: ["1.png", "gone.jpg"]\n```')
            result = travel.rewrite('A/Start.md', source)
            self.assertIn('[[B/Plan|City]] · [[A/Plan|Plan]] · [Next](/Travel/A/Plan#day-1)', result)
            self.assertIn('[Bus](attachment/_/bus.gpx)', result)
            self.assertIn(travel.assets['A/_/1.png'], result)
            self.assertNotIn(travel.assets['B/_/1.png'], result)
            self.assertNotIn('gone.jpg', result)

    def test_deploy_rejects_stale_or_private_material(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for path, content in [('content/Travel/PrivateDocument/test.jpg', ''),
                                  ('meta/Travel/search.json', json.dumps({'url': 'a/PrivateDocuments/card'})),
                                  ('content/Travel/test.md', 'https://example.test/?flightsignature=x'),
                                  ('meta/Travel/graph.json', 'Поезд (Пётр)'),
                                  ('meta/Travel/search.json', 'Гость: Jane Example')]:
                with self.subTest(path=path):
                    file = root / path
                    file.parent.mkdir(parents=True, exist_ok=True)
                    file.write_text(content)
                    with self.assertRaises(ValueError):
                        verify_public(file, path)
