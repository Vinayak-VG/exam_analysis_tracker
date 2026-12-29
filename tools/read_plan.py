"""Reads the study plan PDF (pdfs/*Study Plan*.pdf) into data/plan.js: date, subject, syllabus and reading for every test."""
import json
import re
from datetime import datetime

DAY = r'(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day (\d{1,2} \w+ \d{4})'


def joined(lines, starts):
    """Joins wrapped lines: a new item starts where `starts` says so."""
    out = []
    for x, t in lines:
        if starts(x, t) or not out:
            out.append(t)
        else:
            out[-1] += ('' if out[-1].endswith('/') else ' ') + t
    return [re.sub(r'\s+', ' ', t).strip() for t in out]


def syllabus(lines):
    items = joined(lines, lambda x, t: t.startswith('•'))
    return [re.sub(r'^•\s*', '', t).rstrip(',.;') for t in items if t]


def reading(lines):
    """[[book, [chapters]]]. Chapters are indented under their book, wrapped lines a little further."""
    if not lines:
        return []
    left = min(x for x, _ in lines)
    books = []
    for x, t in lines:
        if x < left + 3:
            if books and not books[-1][1]:
                books[-1][0] += ' ' + t
            else:
                books.append([t, []])
        elif x < left + 8.5 and books:
            books[-1][1].append(t)
        elif books and books[-1][1]:
            books[-1][1][-1] += ' ' + t
    return [[re.sub(r'\s+', ' ', b).strip(' -'), c] for b, c in books]


def parse_plan(pages):
    blocks = []
    for page in pages:
        lines = []
        for g in page['segs']:
            t = ''.join(r[0] for r in g['runs']).replace('\u00a0', ' ').strip()
            if t and g['y'] < 810:
                lines.append((g['x0'], g['y'], t))
        lines.sort(key=lambda l: (l[1], l[0]))
        heads = [(y, m[1]) for x, y, t in lines if x < 60 for m in [re.match(DAY, t)] if m]
        for x, y, t in lines:
            own = next((h for h in heads if abs(h[0] - y) < 4), None)
            if own:
                if not blocks or blocks[-1]['key'] != (id(page), own):
                    blocks.append({'key': (id(page), own), 'date': own[1], 'row': [], 'lines': []})
                blocks[-1]['row'].append((x, t))
            elif blocks:
                blocks[-1]['lines'].append((x, t))
    out = []
    for b in blocks:
        num = next((re.search(r'Test (\d+)', c) for _, c in b['row'] if re.search(r'Test \d+', c)), None)
        if not num:
            continue
        subject = ' '.join(c for a, c in b['row'] if not re.search(r'Test \d+', c) and not re.match(DAY, c)) or 'Revision'
        head = ('Syllabus', 'Primary source', 'Secondary source')
        body = [(x, t) for x, t in b['lines'] if t not in head]
        out.append({'num': int(num[1]), 'date': datetime.strptime(b['date'], '%d %B %Y').strftime('%Y-%m-%d'), 'subject': subject,
                    'syllabus': syllabus([l for l in body if l[0] < 180]),
                    'reading': reading([l for l in body if 180 <= l[0] < 392]) + reading([l for l in body if l[0] >= 392])})
    return out


def write_plan(pages, dest):
    plan = parse_plan(pages)
    nums = [p['num'] for p in plan]
    if nums != list(range(1, len(nums) + 1)):
        raise SystemExit(f'Study plan: tests are not numbered 1 to {len(nums)}: {nums}')
    empty = [p['num'] for p in plan if not p['subject'] or not p['syllabus']]
    if empty:
        raise SystemExit(f'Study plan: no subject or syllabus read for tests {empty}')
    dest.write_text('UPSC.plan = ' + json.dumps(plan, ensure_ascii=False, separators=(',', ':')) + ';\n')
    return plan
