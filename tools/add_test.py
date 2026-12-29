#!/usr/bin/env python3
"""Adds tests to the website.

    python3 tools/add_test.py           # every test whose two PDFs are in pdfs/
    python3 tools/add_test.py 5         # only test 5

For each test it pairs the scorecard (short, scanned) with the question booklet (long),
cross-checks one against the other, merges annotations/test-XX.json (topics and takeaways)
and writes data/tests/test-XX.js. It stops with a clear message if anything does not add up.

Everything shown as the booklet's words is checked against the PDF, letter for letter: the
questions, the options, the explanations, and the sentences quoted under each takeaway.
"""
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from parse_test import LEVELS, parse_booklet, parse_scorecard  # noqa: E402
from read_plan import write_plan  # noqa: E402

CACHE = ROOT / '.cache'
PDFS = ROOT / 'pdfs'
PLAN = []
TOOL = CACHE / 'extract'


def tool(*args):
    src = ROOT / 'tools' / 'extract.swift'
    CACHE.mkdir(exist_ok=True)
    if not TOOL.exists() or TOOL.stat().st_mtime < src.stat().st_mtime:
        print('Building the PDF reader (first run only)...')
        subprocess.run(['swiftc', '-O', str(src), '-o', str(TOOL)], check=True, stderr=subprocess.DEVNULL)
    return subprocess.run([str(TOOL), *map(str, args)], check=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout


def raw(kind, pdf):
    st = pdf.stat()
    f = CACHE / f'{kind}-{re.sub(r"[^A-Za-z0-9]+", "-", pdf.stem)}-{st.st_size}-{int(st.st_mtime)}.json'
    if not f.exists():
        f.write_bytes(tool(kind, pdf))
    return json.loads(f.read_text())


def find_pdfs():
    PDFS.mkdir(exist_ok=True)
    for pdf in ROOT.glob('*.pdf'):  # dropped in the main folder: tidy it away
        if (PDFS / pdf.name).exists():
            sys.exit(f'"{pdf.name}" is in the main folder and in pdfs/. Remove one.')
        pdf.rename(PDFS / pdf.name)
        print(f'  moved {pdf.name} into pdfs/')
    tests = {}
    for pdf in sorted(PDFS.glob('*.pdf')):
        if 'Study Plan' in pdf.name:
            continue
        m = re.search(r'Level\s*(\d+).*?Test\s*(\d+)', pdf.stem)
        if not m:
            print(f'  skipping {pdf.name}: no "Level N ... Test N" in the name')
            continue
        kind = 'scorecard' if int(tool('pages', pdf)) <= 6 else 'booklet'
        slot = tests.setdefault((int(m[1]), int(m[2])), {})
        if kind in slot:
            sys.exit(f'Two {kind}s for test {m[2]}: "{slot[kind].name}" and "{pdf.name}". Remove one.')
        slot[kind] = pdf
    return tests


def kind_of(q):
    """Question format, read from its wording."""
    s = ' '.join(x for x in q['stem'] if isinstance(x, str))
    o = ' '.join(q['opts'].values())
    if q['table']:
        return 'Match & pairs'
    if re.search(r'assertion|Statement 1:|Statement-I\b|explains', s + o):
        return 'Assertion & reasoning'
    if re.search(r'conclusions? based on|How many of the above', s) or re.search(r'correct statements?', o):
        return 'How many are correct'
    if len(re.findall(r'(?:^|\s)(?:\d|I{1,3}|IV)\. ', s)) >= 2 or re.search(r'\b1 (?:and|only|,)', o):
        return 'Multi-statement'
    return 'Direct question'


def letters(s):
    return re.sub(r'[\W_]+', '', s).lower()


class Booklet:
    """The PDF's own text, to check that what the website shows really is in it."""

    def __init__(self, pages):
        self.starts, self.text = [], ''
        for page in pages:
            self.starts.append(len(self.text))
            lines = [''.join(r[0] for r in s['runs']).strip() for s in page['segs']]
            # the difficulty badge can sit in the middle of a wrapped question
            self.text += letters(' '.join(re.sub(r'(?<=[a-z])(EASY|MEDIUM|DIFFICULT|HARD)$', '', t) for t in lines if t not in LEVELS))

    def page(self, quote, first=1):
        """The page a passage starts on, looking from page `first` onwards, or None."""
        at = self.text.find(letters(quote), self.starts[first - 1])
        return None if at < 0 else sum(s <= at for s in self.starts)

    def words_on(self, text, first, last):
        end = self.starts[last] if last < len(self.starts) else len(self.text)
        return all(w.lower() in self.text[self.starts[first - 1]:end] for w in re.findall(r'\d+|[^\W\d_]+', text))


def pieces(parts):
    for p in parts:
        if isinstance(p, dict):
            yield from (c for row in p['table'] for c in row if c)
        else:
            yield p


def apply_fixes(q, fix):
    q['opts'].update(fix.get('opts', {}))
    if 'exp_start' in fix:
        keep = next(i for i, p in enumerate(q['exp']) if isinstance(p, str) and re.match(r'Option [a-d] is', p))
        q['exp'] = [fix['exp_start']] + q['exp'][keep:]
    if 'exp_table' in fix:
        at = next(i for i, p in enumerate(q['exp']) if isinstance(p, dict))
        q['exp'] = [p for p in q['exp'][:at] if isinstance(p, str)] + [{'table': fix['exp_table']}] + [p for p in q['exp'][at:] if isinstance(p, str)]


def build(level, num, pdfs):
    name = f'test-{num:02d}' if level == 1 else f'level-{level}-test-{num:02d}'
    qs = parse_booklet(raw('booklet', pdfs['booklet']))
    head, rows = parse_scorecard(raw('scorecard', pdfs['scorecard']), len(qs))
    problems = []
    if len(qs) != len(rows):
        sys.exit(f'{name}: booklet has {len(qs)} questions but the scorecard lists {len(rows)}.')
    count = Counter(r['status'] for r in rows)
    for label, st in (('correct', 'right'), ('incorrect', 'wrong'), ('unattempted', 'skipped')):
        if head.get(label) is not None and head[label] != count[st]:
            problems.append(f'scorecard says {head[label]} {label}, the table has {count[st]}')
    ranks = head['raw_ranks']
    if len(ranks) != 3:
        problems.append(f'could not read ranks and score: {ranks}')
    score, total = float(ranks[2][0]), ranks[2][1]
    per = total / len(qs)
    worked = count['right'] * per - count['wrong'] * per / 3
    if abs(worked - score) > 0.02:
        problems.append(f'score {score} does not match the answers ({worked:.2f})')
    rank, of = int(float(ranks[1][0])), ranks[1][1]
    pct = (of - rank) / of * 100
    if head.get('percentile') and abs(pct - head['percentile']) > 0.3:
        problems.append(f'rank {rank}/{of} does not match percentile {head["percentile"]}')

    f = ROOT / 'annotations' / f'{name}.json'
    note = json.loads(f.read_text()) if f.exists() else {}
    topic = {n: t for t, ns in note.get('topics', {}).items() for n in ns}
    out, untagged, untaken, unsourced = [], [], [], []
    book = Booklet(raw('booklet', pdfs['booklet']))
    for q, r in zip(qs, rows):
        n = q['n']
        if len(q['opts']) != 4 or not q['right'] or not q['level']:
            problems.append(f'question {n} was not read fully')
        if q.get('exp_right') and q['exp_right'] != q['right']:
            problems.append(f'question {n}: key says {q["right"]}, explanation says {q["exp_right"]}')
        if q['picked'] and r['status'] != 'wrong':
            problems.append(f'question {n}: booklet shows a wrong pick but the scorecard says {r["status"]}')
        fix = note.get('fix', {}).get(str(n), {})
        apply_fixes(q, fix)
        first, last = q['page'] + 1, (qs[n]['page'] + 1 if n < len(qs) else len(book.starts))
        typed = {letters(t) for t in [*fix.get('opts', {}).values(), fix.get('exp_start', ''), *pieces([{'table': fix.get('exp_table', [])}])]}
        for text in [*pieces(q['stem']), *q['opts'].values(), *pieces(q['exp'])]:
            if letters(text) in typed:  # the PDF's text layer is garbled here, so check it word by word
                if not book.words_on(text, first, last):
                    problems.append(f'question {n}: the repaired text "{text[:60]}" has words that are not on pages {first}-{last}')
            else:
                at = book.page(text, first)
                if not at or at > last:
                    problems.append(f'question {n}: "{text[:60]}" is not word for word in the booklet')
        subject = next((s for s, ns in note.get('subjects', {}).items() if n in ns), None)
        d = {'n': n, 'status': r['status'], 'level': q['level'], 'topic': topic.get(n, 'Untagged'), 'kind': kind_of(q), 'stem': [
            {'table': p['table']} if isinstance(p, dict) else p for p in q['stem']], 'opts': q['opts'], 'right': q['right'], 'rightPct': q['right_pct']}
        if subject:  # only needed for revision tests, which mix subjects
            d['subject'] = subject
        if n not in topic:
            untagged.append(n)
        if r['status'] == 'wrong':
            d['picked'], d['pickedPct'] = q['picked'], q.get('picked_pct')
        if r['status'] != 'right':
            d['takeaway'] = note.get('takeaways', {}).get(str(n), '')
            if not d['takeaway']:
                untaken.append(n)
            quotes = note.get('sources', {}).get(str(n), [])
            if not quotes:
                unsourced.append(n)
            d['source'] = []
            for quote in quotes:
                at = book.page(quote, first)
                if not at or at > last or letters(quote) not in letters(' '.join(pieces(q['exp']))):
                    problems.append(f'question {n}: the source "{quote[:60]}" is not in the booklet\'s explanation')
                d['source'].append([at, quote])
        d['page'] = book.page(next(p for p in pieces(q['exp']) if letters(p) not in typed), first) or first
        d['exp'] = [{'table': p['table']} if isinstance(p, dict) else p for p in q['exp']]
        fig = note.get('figures', {}).get(str(n))
        if fig:
            img = ROOT / 'data' / 'figures' / f'{name}-q{n}.jpg'
            img.parent.mkdir(parents=True, exist_ok=True)
            tool('crop', pdfs['booklet'], fig['page'], *fig['box'], img)
            d['figure'] = {'src': f'data/figures/{img.name}', 'alt': fig['alt']}
        out.append(d)
    if problems:
        sys.exit(f'{name} was NOT added:\n  - ' + '\n  - '.join(problems))

    offline = (int(float(ranks[0][0])), ranks[0][1])
    test = {'id': f'l{level}t{num}', 'num': num, 'level': level, 'series': 'SFG 2027', 'date': note.get('date'),
            'title': note.get('title', f'Test {num}'), 'subject': note.get('subject', 'General Studies'),
            'score': score, 'total': total, 'rank': rank, 'of': of, 'offlineRank': offline[0], 'offlineOf': offline[1], 'questions': out}
    dest = ROOT / 'data' / 'tests' / f'{name}.js'
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text('UPSC.add(' + json.dumps(test, ensure_ascii=False, separators=(',', ':')) + ');\n')
    print(f'  {name}: {score}/{total}, {count["right"]} right, {count["wrong"]} wrong, {count["skipped"]} skipped, all checks passed')
    planned = next((p for p in PLAN if p['num'] == num and level == 1), {})
    unsorted = [d['n'] for d in out if 'subject' not in d] if 'Revision' in planned.get('subject', '') else []
    if unsorted:
        print(f'    revision test: give each question a subject in {f.relative_to(ROOT)}, still missing for {unsorted}')
    if untagged or untaken or unsourced:
        print(f'    still to annotate in {f.relative_to(ROOT)}: topics for {untagged or "none"}, takeaways for {untaken or "none"}, sources for {unsourced or "none"}')


def study_plan():
    pdfs = sorted(PDFS.glob('*Study Plan*.pdf'), key=lambda p: p.stat().st_mtime)
    if pdfs:
        plan = write_plan(raw('booklet', pdfs[-1]), ROOT / 'data' / 'plan.js')
        PLAN.extend(plan)
        print(f'  study plan: {len(plan)} tests, {plan[0]["date"]} to {plan[-1]["date"]}')


def main():
    want = {int(a) for a in sys.argv[1:]}
    tests = find_pdfs()
    study_plan()
    for (level, num), pdfs in sorted(tests.items()):
        if want and num not in want:
            continue
        if len(pdfs) < 2:
            print(f'  test {num}: only the {list(pdfs)[0]} is here, waiting for the other PDF')
            continue
        build(level, num, pdfs)
    files = sorted(p.name for p in (ROOT / 'data' / 'tests').glob('*.js'))
    (ROOT / 'data' / 'manifest.js').write_text('UPSC.manifest = ' + json.dumps(files) + ';\n')
    print(f'Website now has {len(files)} tests.')


if __name__ == '__main__':
    main()
