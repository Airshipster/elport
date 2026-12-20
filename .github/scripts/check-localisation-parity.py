"""Prevent portfolio sections and Russian source copy drifting across locales.

Update the Russian fingerprint only after the English and Azerbaijani copy has
been reviewed and updated: python .github/scripts/check-localisation-parity.py --update-baseline
"""
import hashlib
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parents[2]
BASELINE = Path(__file__).with_name('localisation-ru-baseline.json')
SECTIONS = {'selected-work', 'initiatives', 'research', 'publications', 'talks'}
STRUCTURAL_ATTRS = {
    'class', 'id', 'href', 'src', 'target', 'rel', 'style',
    'data-project', 'data-group', 'data-collapse-hidden', 'data-expand-group',
    'data-embed-trigger', 'data-interactive', 'data-src', 'data-kind',
    'data-external', 'data-video-id', 'data-talk-trigger', 'hidden',
}
TEXT_ATTRS = {'aria-label', 'title', 'alt', 'placeholder', 'data-title',
              'data-expand-label', 'data-expand-title'}


def normalise_url(value, tag, attr):
    if not value:
        return value
    url = urlsplit(value)
    if tag == 'iframe' and url.path.endswith('talk-shortlist-card.html'):
        query = dict(parse_qsl(url.query, keep_blank_values=True))
        item = json.loads(query['item'])
        for field in ('place', 'event', 'name'):
            item.pop(field, None)
        query['item'] = json.dumps(item, ensure_ascii=False, sort_keys=True)
        query['lang'] = '<language>'
        return url.path, tuple(sorted(query.items()))
    if attr == 'data-src' and url.path.endswith('/cosmic-exploration/'):
        query = [(k, '<language>' if k == 'lang' else v)
                 for k, v in parse_qsl(url.query, keep_blank_values=True)]
        return urlunsplit((url.scheme, url.netloc, url.path, urlencode(query), url.fragment))
    return value


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.sections = {name: [] for name in SECTIONS}
        self.section_stack = []
        self.copy = []
        self.skip = 0
        self.language = None
        self.styles = []
        self.scripts = []
        self.noindex = False
        self.feed(text)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag in {'script', 'style', 'section'}:
            self.handle_endtag(tag)

    def handle_starttag(self, tag, attrs):
        values = {k: (v or '') for k, v in attrs}
        if tag == 'html':
            self.language = values.get('lang')
        if tag == 'meta' and values.get('name', '').lower() == 'robots':
            self.noindex = 'noindex' in values.get('content', '').lower()
        if tag == 'link':
            self.styles.append(values.get('href', '').split('?')[0])
        if tag == 'script':
            self.scripts.append(values.get('src', '').split('?')[0])
        if tag == 'section':
            self.section_stack.append(values.get('id'))
        active = next((x for x in reversed(self.section_stack) if x in SECTIONS), None)
        if active:
            relevant = []
            for key in sorted(STRUCTURAL_ATTRS & values.keys()):
                value = values[key]
                if key in {'class', 'rel'}:
                    value = tuple(sorted(value.split()))
                elif key in {'href', 'src', 'data-src'}:
                    value = normalise_url(value, tag, key)
                relevant.append((key, value))
            self.sections[active].append((tag, tuple(relevant)))
        if tag not in {'script', 'style'}:
            for key in sorted(TEXT_ATTRS & values.keys()):
                if values[key].strip():
                    self.copy.append([tag, '@' + key, ' '.join(values[key].split())])
            if tag == 'iframe' and 'talk-shortlist-card.html' in values.get('src', ''):
                query = dict(parse_qsl(urlsplit(values['src']).query, keep_blank_values=True))
                item = json.loads(query['item'])
                for key in ('place', 'event', 'name'):
                    if item.get(key):
                        self.copy.append([tag, 'item.' + key, item[key]])
        if tag in {'script', 'style'}:
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in {'script', 'style'}:
            self.skip -= 1
        if tag == 'section':
            if not self.section_stack:
                raise ValueError('Unbalanced section')
            self.section_stack.pop()

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.copy.append(['text', ' '.join(data.split())])


def fingerprint(page):
    data = json.dumps(page.copy, ensure_ascii=False, separators=(',', ':'))
    return hashlib.sha256(data.encode('utf-8')).hexdigest()


def main():
    files = {'ru': 'index-ru.html', 'en': 'index-en.html', 'az': 'index-az.html'}
    pages = {lang: Page((ROOT / name).read_text(encoding='utf-8'))
             for lang, name in files.items()}
    errors = []
    for lang, page in pages.items():
        if page.language != lang:
            errors.append(f'{files[lang]}: incorrect document language')
        if not page.noindex:
            errors.append(f'{files[lang]}: noindex is missing')
        for asset, names in [('portfolio-integration.css', page.styles),
                             ('portfolio-integration.js', page.scripts)]:
            if names.count(asset) != 1:
                errors.append(f'{files[lang]}: expected one {asset}')
        for section in SECTIONS:
            if not page.sections[section]:
                errors.append(f'{files[lang]}: missing section {section}')
            elif lang != 'ru' and page.sections[section] != pages['ru'].sections[section]:
                errors.append(f'{files[lang]}: {section} structure or links differ from Russian')
    if (ROOT / 'index.html').read_bytes() != (ROOT / 'index-en.html').read_bytes():
        errors.append('index.html and index-en.html must remain in sync')
    current = fingerprint(pages['ru'])
    chronicle = (ROOT / 'chronicle.html').read_bytes().replace(b'\r\n', b'\n')
    chronicle_fingerprint = hashlib.sha256(chronicle).hexdigest()
    for lang, name in [('ru', 'chronicle.html'), ('en', 'chronicle-en.html'), ('az', 'chronicle-az.html')]:
        page = Page((ROOT / name).read_text(encoding='utf-8'))
        if page.language != lang or not page.noindex:
            errors.append(f'{name}: incorrect language or missing noindex')
    update = sys.argv[1:] == ['--update-baseline']
    if not update:
        if not BASELINE.exists():
            errors.append('Russian copy baseline is missing')
        else:
            saved = json.loads(BASELINE.read_text(encoding='utf-8'))
            if saved.get('sha256') != current:
                errors.append('Russian copy changed: review EN/AZ translations before updating the baseline')
            if saved.get('chronicle_sha256') != chronicle_fingerprint:
                errors.append('Russian chronicle changed: review EN/AZ versions before updating the baseline')
    if errors:
        print('\n'.join(errors), file=sys.stderr)
        return 1
    if update:
        BASELINE.write_text(json.dumps({'sha256': current, 'chronicle_sha256': chronicle_fingerprint}, indent=2) + '\n', encoding='utf-8')
        print('Russian copy baseline updated after localisation checks')
    else:
        print('RU, EN and AZ portfolio structure and Russian copy baseline match')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
