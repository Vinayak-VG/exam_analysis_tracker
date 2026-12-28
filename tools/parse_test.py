"""Turns the raw output of extract.swift into clean, cross-checked questions."""
import re

LEVELS = {'EASY', 'MEDIUM', 'DIFFICULT', 'HARD', 'MODERATE'}
STARTS = re.compile(r'^(\d{1,2}[.)]\s|[●•▪o]\s|[A-E][.)]\s|[IVX]{1,4}[.)]\s|\(?[a-d]\)\s|Options?\s[a-d1-9]|Statements?[\s-]|List I|Pairs?\s\d|Exp:|Select |Which |How many|Code|Note|Source|Therefore|Hence,)')


def paragraphs(lines, right):
    """Joins wrapped lines. A line wrapped if the next word could not have fitted on it."""
    out = []
    prev = None
    for l in lines:
        t = l['t'].strip()
        if not t:
            continue
        if prev is not None:
            cw = max(4.5, (prev['x1'] - prev['x0']) / max(len(prev['t'].strip()), 1))
            wrapped = t[0].islower() or prev['x1'] + cw * (len(t.split()[0]) + 1) > right - 4
            if wrapped and not (STARTS.match(t) and re.search(r'[.:?;)]$', prev['t'].strip())):
                out[-1] += ('' if out[-1].endswith('-') else ' ') + t
                prev = l
                continue
        out.append(t)
        prev = l
    return [re.sub(r'\s+', ' ', p) for p in out]


def cells(lines):
    """Splits one table column into cells: lines inside a cell sit close together."""
    out = []
    for l in lines:
        if out and l['p'] == out[-1][-1]['p'] and l['y'] - out[-1][-1]['y'] < 22:
            out[-1].append(l)
        else:
            out.append([l])
    return [{'t': re.sub(r'\s+', ' ', ' '.join(l['t'].strip() for l in c)), 'p': c[0]['p'], 'y': sum(l['y'] for l in c) / len(c)} for c in out]


def blocks(lines, right):
    """Paragraphs, with side-by-side columns turned into {'table': rows}."""
    side = [i for i, l in enumerate(lines) if l['x0'] > 170 and any(
        m['p'] == l['p'] and abs(m['y'] - l['y']) < 26 and m['x1'] < l['x0'] - 8 for m in lines[max(0, i - 6):i + 6] if m is not l)]
    groups = []
    for i in side:
        if groups and i - groups[-1][-1] <= 9:
            groups[-1].append(i)
        else:
            groups.append([i])
    groups = [g for g in groups if len(g) >= 3]
    if not groups:
        return paragraphs(lines, right)
    out, pos = [], 0
    for g in groups:
        a = g[0]
        top = min(lines[i]['y'] for i in g if lines[i]['p'] == lines[a]['p'])
        # the first left-hand cell can start just before the first right-hand one
        while a > pos and lines[a - 1]['p'] == lines[g[0]]['p'] and lines[a - 1]['y'] > top - 14:
            a -= 1
        b = g[-1]
        while b + 1 < len(lines) and lines[b + 1]['p'] == lines[b]['p'] and lines[b + 1]['y'] - lines[b]['y'] < 19 and lines[b + 1]['x0'] > 90:
            b += 1
        seg = lines[a:b + 1]
        edges = []
        for l in sorted(seg, key=lambda l: l['x0']):
            if not edges or l['x0'] - edges[-1] > 45:
                edges.append(l['x0'])
        cols = [cells([l for l in seg if max(e for e in edges if e <= l['x0'] + .01) == e]) for e in edges]
        out += paragraphs(lines[pos:a], right)
        if len({len(c) for c in cols}) == 1:
            out.append({'table': [[c['t'] for c in r] for r in zip(*cols)]})
        else:  # uneven columns: line rows up by height on the page
            base = max(cols, key=len)
            rows = [['' for _ in cols] for _ in base]
            for ci, col in enumerate(cols):
                for c in col:
                    k = min(range(len(base)), key=lambda k: (abs(base[k]['p'] - c['p']), abs(base[k]['y'] - c['y'])))
                    rows[k][ci] = (rows[k][ci] + ' ' + c['t']).strip()
            out.append({'table': rows, 'uneven': True})
        pos = b + 1
    return out + paragraphs(lines[pos:], right)


def parse_booklet(pages):
    qs, q, part = [], None, None
    for pi, page in enumerate(pages):
        for s in page['segs']:
            t = ''.join(r[0] for r in s['runs']).replace('\u00a0', ' ')
            st = t.strip()
            line = {'t': t, 'x0': s['x0'], 'x1': s['x1'], 'y': s['y'], 'p': pi}
            m = re.match(r'^Q\.(\d+)\)\s*(.*)', st)
            if m and int(m[1]) == len(qs) + 1:
                q = {'n': int(m[1]), 'level': None, 'stem': [], 'opts': [], 'exp': [], 'right': None, 'picked': None, 'page': pi, 'y': s['y']}
                qs.append(q)
                part = 'stem'
                line['t'] = m[2]
            if q is None:
                continue
            m = re.search(r'[a-z](EASY|MEDIUM|DIFFICULT|HARD)$', st)  # badge glued to the end of a line
            if m and part == 'stem' and not q['level']:
                q['level'] = m[1].lower()
                line['t'] = t = st[:m.start() + 1]
            if st in LEVELS and s['x0'] > 430:
                q['level'] = {'HARD': 'DIFFICULT', 'MODERATE': 'MEDIUM'}.get(st, st).lower()
                continue
            if part != 'exp':
                if st.startswith('My Surety'):
                    part = 'opts'
                    continue
                if st == 'N/A':
                    continue
                if st.startswith('Explanation :'):
                    part = 'exp'
                    continue
                m = re.match(r'^([\d.]+)% (Got it right|Marked this)$', st)
                if m and q['opts']:
                    o = q['opts'][-1]
                    if m[2] == 'Got it right':
                        q['right'], q['right_pct'] = o['k'], float(m[1])
                    else:
                        q['picked'], q['picked_pct'] = o['k'], float(m[1])
                    continue
                m = re.match(r'^([a-d]):\)\s*(.*)', st)
                if m:
                    part = 'opts'
                    q['opts'].append({'k': m[1], 'lines': [{**line, 't': m[2]}]})
                    continue
            if part == 'opts' and q['opts']:
                q['opts'][-1]['lines'].append(line)
            elif part in ('stem', 'exp'):
                q[part].append(line)
    for q in qs:
        q['stem'] = blocks(q['stem'], 455)
        q['opts'] = {o['k']: re.sub(r'\s+', ' ', ' '.join(l['t'].strip() for l in o['lines'])) for o in q['opts']}
        q['exp'] = blocks(q['exp'], 508)
        q['table'] = any(isinstance(x, dict) for x in q['stem'])
        if q['exp'] and isinstance(q['exp'][0], str) and re.match(r'^Exp:?\)?', q['exp'][0]):
            m = re.search(r'[Oo]ption\s*\(?([a-dA-D])\)?', q['exp'][0])
            q['exp_right'] = m[1].lower() if m else None
            q['exp'][0] = re.sub(r'^Exp:?\)?\s*[Oo]ption\s*\(?[a-dA-D]\)?\s*is (the )?correct( answer)?\.?\s*', '', q['exp'][0])
            q['exp'] = [e for e in q['exp'] if e]
    return qs


STATUS = {'correct': 'right', 'incorrect': 'wrong', 'notattempted': 'skipped'}


def fix_pct(s):
    """All plausible readings of an OCR percentage whose decimal point may be lost."""
    d = re.sub(r'[^\d.]', '', s.replace('O', '0').replace('l', '1').replace('I', '1'))
    c = set()
    try:
        c.add(float(d))
    except ValueError:
        pass
    b = d.replace('.', '')
    for i in range(1, len(b)):
        c.add(float(b[:i] + '.' + b[i:]))
    return [x for x in c if 0 <= x <= 100]


def parse_scorecard(pages, count):
    rows, head = [], {}
    first = [(o['y'], o['x'], o['t']) for o in pages[0]]
    nums = [re.search(r'([\d.]+)\s*/\s*(\d+)\s*$', t) for y, x, t in sorted(first, key=lambda o: o[1]) if y < 0.09 and '/' in t]
    vals = [(m[1], int(m[2])) for m in nums if m]
    head['raw_ranks'] = vals
    for y, x, t in first:
        if t.strip() in ('Correct', 'Incorrect', 'Unattempted') and y < 0.27 and x < 0.2:
            n = [int(u) for v, w, u in first if abs(v - y) < 0.008 and 0.2 < w < 0.34 and u.strip().isdigit()]
            head[t.strip().lower()] = n[0] if n else None
    pc = sorted((y, float(re.sub(r'[^\d.]', '', t))) for y, x, t in first if 0.17 < y < 0.215 and 0.68 < x < 0.8 and '%' in t)
    head['percentile'] = pc[0][1] if pc else None
    head['accuracy'] = pc[1][1] if len(pc) > 1 else None
    for pi, page in enumerate(pages):
        for o in page:
            k = re.sub(r'[^a-z]', '', o['t'].lower())
            if k in STATUS and 0.18 < o['x'] < 0.26 and (pi > 0 or o['y'] > 0.6):
                cells = {}
                for c in page:
                    if abs(c['y'] - o['y']) < 0.008:
                        for name, a, b in (('c', .42, .5), ('w', .55, .64), ('u', .7, .82)):
                            if a < c['x'] < b:
                                cells[name] = c['t']
                rows.append((pi, o['y'], STATUS[k], cells))
    rows.sort(key=lambda r: r[:2])
    out = []
    for i, (_, _, st, c) in enumerate(rows, 1):
        if c.get('c') and c.get('w') and not c.get('u'):  # column missed by OCR: it is whatever is left
            c['u'] = '%.2f' % (100 - float(re.sub(r'[^\d.]', '', c['c'])) - float(re.sub(r'[^\d.]', '', c['w'])))
        best = min(((abs(a + b + u - 100), a, b, u) for a in fix_pct(c.get('c', '')) for b in fix_pct(c.get('w', '')) for u in fix_pct(c.get('u', ''))), default=None)
        out.append({'n': i, 'status': st, 'peer': best[1:] if best and best[0] < 0.06 else None, 'raw': c})
    return head, out
