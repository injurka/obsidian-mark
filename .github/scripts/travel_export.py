"""Prepare the public Travel snapshot before the CLI builds search and backlinks."""
import hashlib
import html
import json
import re
import shutil
import subprocess
from collections import defaultdict
from pathlib import Path, PurePosixPath
from urllib.parse import parse_qs, quote, unquote, urlsplit

from travel_summaries import expand_summaries

PRIVATE = re.compile(r'privatedocuments?|00 - checklist', re.I)
# Booking credentials can be in a URL path, query string or client-side hash.
SIGNED = re.compile(r'(?:tripsignature|flightsignature|access_token|x-amz-signature|signature|'
                    r'orderid|billno|ticketno|cardid|bookingid|pnr)=|LPA:1\$|'
                    r'voucher\.fontour\.com/|fontour\.com/user/|trip\.com/online/orderdetail', re.I)
TRAVELLER = re.compile(r'(\b(?:пассажир|гость|guest|passenger)\b\**[ \t]*:\**[ \t]*)'
                       r'[a-zа-яё-]+(?:[ \t]+[a-zа-яё-]+){0,2}', re.I)
SEAT = re.compile(r'^([ \t]*[*-][ \t]+)[a-zа-яё-]+(?=:[ \t]+(?:вагон|coach)\b)', re.I | re.M)
TRAIN_TITLE = re.compile(r'\bПоезд \([А-ЯЁ][а-яё]+\)')
IMAGES = {'.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'}
ATTACHMENTS = {'.gpx', '.kml', '.html', '.txt', '.pdf'}
WIKI = re.compile(r'(!?)\[\[([^\]\n|]+?)(?:\\?\|([^\]\n]*))?\]\]')
GALLERY = re.compile(r'^([ \t]*)```gallery[ \t]*\n(.*?)^\1```[ \t]*$', re.S | re.M)
PHOTO = re.compile(r'''["']([^"'\n]+?\.(?:png|jpe?g|webp|svg|gif))["']''', re.I)


def public_files(root):
    # Match the CI checkout even when generating directly in the author's vault.
    names = subprocess.check_output(['git', 'ls-files', '-z', '--', '.'], cwd=root).decode().split('\0')
    files = []
    for name in filter(None, names):
        path = root / name
        if PRIVATE.search(name) or any(x.startswith('.') for x in Path(name).parts):
            continue
        if path.is_symlink() or not path.resolve().is_relative_to(root.resolve()) or not path.is_file():
            raise ValueError(f'Unexpected file in Travel: {name}')
        files.append(name)
    return files


def public_text(text):
    # Never leave a working voucher / order link in Markdown, FTS or graph data.
    def clean_url(m):
        url = unquote(m[0])
        return '🔒' if PRIVATE.search(url) or SIGNED.search(url) else m[0]

    text = re.sub(r'https?://[^\s)<>"]+', clean_url, text)
    text = re.sub(r'!?\[([^\]\n]*)\]\((?:🔒|[^)\n]*?PrivateDocuments?[^)\n]*)\)', '🔒', text, flags=re.I)
    text = WIKI.sub(lambda m: '🔒' if PRIVATE.search(unquote(m[2])) else m[0], text)
    text = re.sub(r'\S*PrivateDocuments?[^\s,;]*', '🔒', text, flags=re.I)
    text = re.sub(r'У0\d{10,}', '•••', text)
    # Codes copied into prose can grant access even after the document is removed.
    text = TRAVELLER.sub(r'\1•••', text)
    text = SEAT.sub(r'\1•••', text)
    text = TRAIN_TITLE.sub('Поезд — маршрут', text)
    text = re.sub(r'(?i)(\b(?:pin[- ]код|пин[- ]код|пароль|код выкупа|код получения|заказ|бронь|'
                  r'код подтверждения|PNR|booking|confirmation|номер бронирования|бронирование|e-ticket|ваучер)'
                  r'[*: №)`]*)(?=[A-Z\d-]*\d)[A-Z\d-]{4,}\b', r'\1•••', text)
    # Do not mask coordinates, public URLs, gallery names or schedule dates.
    text = re.sub(r'https?://[^\s)<>"]+|\b[\w.-]+\.(?:png|webp|jpe?g)|'
                  r'(?<![\w./+-])[А-ЯA-Z]?(?=[A-Z\d]*\d)[A-Z\d]{8,}(?:-\d+)?(?![\w/-])',
                  lambda m: m[0] if '.' in m[0] or '://' in m[0] else '•••', text)
    return text


def project(path):
    parts = path.split('/')
    return '/'.join(parts[:2]) if parts[0] == '- TODO' else parts[0]


class Travel:
    def __init__(self, root, files):
        self.root = root
        self.names = defaultdict(list)
        self.assets = {}
        self.notes = {}
        self.missing = set()
        for name in files:
            path = PurePosixPath(name)
            if path.suffix.lower() == '.md':
                exported = TRAIN_TITLE.sub('Поезд — маршрут', name)
                if exported in self.notes:
                    raise ValueError('Duplicate public note title')
                self.notes[exported] = public_text((root / name).read_text(encoding='utf-8'))
                path, name = PurePosixPath(exported), exported
            elif path.suffix.lower() in IMAGES | ATTACHMENTS:
                self.assets[name] = path.name
            else:
                continue  # importer configuration, not a document
            self.names[path.name].append(name)
        for name in self.assets:
            # The CLI flattens media into _. Disambiguate by source path, never by scan order.
            if len(self.names[self.assets[name]]) > 1:
                self.assets[name] = hashlib.sha256(name.encode()).hexdigest()[:12] + '-' + self.assets[name]

    def resolve(self, src, link):
        path = unquote(link).strip().lstrip('/').removeprefix('Personal Note/Travel/').removeprefix('Travel/')
        if not path:
            return src
        if PurePosixPath(path).suffix.lower() not in IMAGES | ATTACHMENTS | {'.md'}:
            path += '.md'
        candidates = self.names.get(PurePosixPath(path).name, [])
        for exact in (path, str(PurePosixPath(src).parent / path), project(src) + '/' + path):
            if exact in candidates:
                return exact
        # Older hubs predate the trip number added to route-plan filenames.
        if path.endswith('/Маршрутный план.md'):
            plans = [n for n in self.notes if project(n) == project(src)
                     and PurePosixPath(n).name.startswith('Маршрутный план (')]
            if len(plans) == 1:
                return plans[0]
        for matches in ([n for n in candidates if project(n) == project(src)],
                        [n for n in candidates if n.endswith('/' + path)], candidates):
            if len(matches) == 1:
                return matches[0]

    def rewrite(self, src, text):
        def link(m):
            embed, path, title = m.groups()
            name, _, anchor = path.partition('#')
            target = self.resolve(src, name)
            label = title or anchor or PurePosixPath(name).name
            if not target:
                self.missing.add((src, name))
                return title or ('🔒' if PurePosixPath(name).suffix.lower() in ATTACHMENTS | IMAGES else label)
            if target in self.assets:
                filename = self.assets[target]
                if embed and PurePosixPath(target).suffix.lower() in IMAGES:
                    return f'![[_/{filename}]]'
                return f'[{label}](attachment/_/{quote(filename, safe="")})'
            stem = target[:-3]
            if '/_/' in target and not anchor:
                return f'[{label}](/Travel/{stem})'
            if anchor:
                slug = re.sub(r'[^\w]+|_+', '-', anchor.lower()).strip('-')
                return f'[{label}](/Travel/{stem}#{slug})'
            return f'[[{stem}|{label}]]'

        def gallery(m):
            body = m[2]
            if 'images:' not in body:
                return m[0]
            title, images = body.split('images:', 1)
            photos = []
            for name in PHOTO.findall(images):
                target = self.resolve(src, name)
                if target in self.assets:
                    photos.append('_/' + self.assets[target])
                else:
                    self.missing.add((src, name))
            if not photos:
                return '_Фотографии недоступны._'
            return f'{m[1]}```gallery\n{title}images: {json.dumps(photos, ensure_ascii=False)}\n{m[1]}```'

        # Google's map frames are blocked by the reader's COEP. Link to the same
        # place or route instead of leaving a blank 350px rectangle in the article.
        def location(m):
            url = html.unescape(m[1])
            parsed = urlsplit(url)
            if parsed.hostname not in {'maps.google.com', 'www.google.com'}:
                return m[0]
            args = parse_qs(parsed.query)
            title = args.get('q', [''])[0]
            if 'saddr' in args and 'daddr' in args:
                title = args['saddr'][0] + ' → ' + args['daddr'][0]
            if not title and '/place/' in parsed.path:
                title = unquote(parsed.path.split('/place/')[1].split('/')[0]).replace('+', ' ')
            url = re.sub(r'&output=embed\b', '', url)
            return (f'<a class="travel-location" href="{html.escape(url)}" target="_blank" '
                    f'rel="noopener noreferrer">↗ Google Maps · {html.escape(title)}</a>')

        text = re.sub(r'<iframe[^>]+src="(https://[^"]+)"[^>]*>\s*</iframe>', location, text)
        text = GALLERY.sub(gallery, text)
        text = re.sub(r'\[([^\]\n]+)\]\(file:///[^)\n]+?/(?:Personal%20Note|Personal Note)/Travel/([^)\n]+)\)',
                      lambda m: f'[[{unquote(m[2])}|{m[1].strip("*")}]]', text)
        text = re.sub(r'file://[^\s)`]+', 'локальный файл', text)
        # A fenced example / Mermaid node is not a wiki reference.
        return re.sub(r'^```.*?^```[ \t]*$|\x60[^\x60\n]+\x60|!?\[\[[^\]\n]+\]\]',
                      lambda m: WIKI.sub(link, m[0]) if m[0].startswith(('[[', '![[')) else m[0],
                      text, flags=re.M | re.S)

    def stage(self, directory):
        for name, text in expand_summaries(self.notes).items():
            target = directory / name
            target.parent.mkdir(parents=True, exist_ok=True)
            content = self.rewrite(name, text)
            if PRIVATE.search(unquote(content)) or SIGNED.search(unquote(content)):
                raise ValueError(f'Private reference in {name}')
            target.write_text(content, encoding='utf-8')
        print(f'Travel: {len(self.notes)} notes, {len(self.assets)} assets, '
              f'{len(self.missing)} unavailable references')

    def finish(self, output):
        vault = output / 'content/Travel'
        if {p.relative_to(vault).as_posix() for p in vault.rglob('*.md')} != self.notes.keys():
            raise ValueError('Incomplete Travel markdown export')
        for src, filename in self.assets.items():
            shutil.copyfile(self.root / src, vault / '_' / filename)
        for path in (vault / 'nav.json', output / 'meta/Travel/tree.json'):
            items = json.loads(path.read_text())

            def revisions(children, folder):
                for item in children:
                    file = folder / item['sysname']
                    if item['type'] == 'file':
                        data = file.with_name(file.name + '.md').read_bytes()
                        item['meta']['revision'] = hashlib.sha256(data).hexdigest()
                    else:
                        revisions(item.get('children', []), file)
            revisions(items, vault)
            for section in items:
                if section['type'] != 'directory':
                    continue
                folder = section['sysname']
                title = re.sub(r'^(?:--|\d+) ', '', folder)
                hubs = [n for n in self.notes if str(PurePosixPath(n).parent) == folder
                        and PurePosixPath(n).stem.removeprefix('⌖ ') == title]
                plans = [n for n in self.notes if n.startswith(folder + '/')
                         and PurePosixPath(n).stem.startswith('Маршрутный план')]
                if hubs or len(plans) == 1:
                    hub = (hubs or plans)[0]
                    section['landing'] = hub[:-3]
                    cover = re.search(r'^cover:\s*(.+)$', self.notes[hub], re.M)
                    if cover:
                        image = self.resolve(hub, cover[1].strip(' "\''))
                        if image in self.assets:
                            section['cover'] = '_/' + self.assets[image]
                    days = sum(1 for n in self.notes if n.startswith(folder + '/')
                               and 'Маршрутный план/' in n and re.match(r'^\d{2}\D', PurePosixPath(n).name))
                    if days:
                        unit = 'день' if days % 10 == 1 and days != 11 else (
                            'дня' if 2 <= days % 10 <= 4 and not 12 <= days <= 14 else 'дней')
                        section['subtitle'] = f'{days} {unit}'
            path.write_text(json.dumps(items, ensure_ascii=False, indent=2))


def verify_public(file, key):
    """Last check before any manifest mutation, including metadata and search."""
    if not key.startswith(('content/Travel/', 'meta/Travel/')):
        return
    if PRIVATE.search(unquote(key)) or TRAIN_TITLE.search(unquote(key)):
        raise ValueError(f'Excluded Travel path: {key}')
    if file.suffix.lower() not in IMAGES | {'.pdf'}:
        text = unquote(file.read_text(encoding='utf-8'))
        if any(pattern.search(text) for pattern in (PRIVATE, SIGNED, TRAVELLER, SEAT, TRAIN_TITLE)):
            raise ValueError(f'Private reference in {key}')
