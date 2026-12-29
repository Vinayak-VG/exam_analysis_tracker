/* Core: test data, shared helpers and the panel registry. */
window.UPSC = {
  tests: [], manifest: [], plan: [], panels: {}, pages: {}, layout: {},

  add(t) {
    /* The study plan gives each test its date and subject. A mixed test can name a subject per question. */
    t.plan = t.level === 1 && this.plan.find(p => p.num === t.num);
    if (t.plan) { t.date = t.plan.date; t.subject = t.plan.subject; }
    t.questions.forEach(q => { q.id = t.id + '-' + q.n; q.test = t; q.subject = q.subject || t.subject; });
    this.tests.push(t);
    this.tests.sort((a, b) => a.level - b.level || a.num - b.num);
  },
  /* A panel is one self-contained card. layout.js decides which page shows it. */
  panel(id, def) { this.panels[id] = { id, ...def }; },
  page(id, def) { this.pages[id] = { id, ...def }; },

  test(id) { return this.tests.find(t => t.id === id); },
  question(id) { const t = this.test(id.slice(0, id.lastIndexOf('-'))); return t && t.questions.find(q => q.id === id); },
  all() { return this.tests.flatMap(t => t.questions); },
  mistakes() { return this.all().filter(q => q.status !== 'right'); },
  /* Subjects in study plan order */
  subjects() { const has = new Set(this.all().map(q => q.subject)); return [...new Set([...this.plan.map(p => p.subject), ...has])].filter(s => has.has(s)); },
  name(t) { return (this.tests.some(x => x.level !== this.tests[0].level) ? 'L' + t.level + ' ' : '') + 'Test ' + t.num; }
};

const U = {
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  /* **bold** in takeaways */
  rich: s => U.esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<em>$1</em>'),
  num: (x, d = 2) => Number(x.toFixed(d)).toString(),
  pct: x => Math.round(x * 100) + '%',
  many: (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's'),
  list: a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1],
  el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; },
  group(items, key) { const m = new Map(); items.forEach(i => { const k = key(i); m.has(k) ? m.get(k).push(i) : m.set(k, [i]); }); return m; },
  date: (d, o = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00').toLocaleDateString('en-IN', o),
  link: (page, params) => '#/' + page + (params ? '?' + new URLSearchParams(params) : ''),

  /* Marks: +2 right, one third of that lost for a wrong answer. */
  per: q => q.test.total / q.test.questions.length,
  lost: q => q.status === 'wrong' ? U.per(q) * 4 / 3 : q.status === 'skipped' ? U.per(q) : 0,

  tally(qs) {
    const c = { right: 0, wrong: 0, skipped: 0, n: qs.length };
    qs.forEach(q => c[q.status]++);
    c.tried = c.right + c.wrong;
    c.share = c.n ? c.right / c.n : 0;
    c.accuracy = c.tried ? c.right / c.tried : 0;
    return c;
  },
  /* Most people got it right and she did not: the cheapest marks to win back. */
  EASY: 60,
  easyMiss: q => q.status !== 'right' && q.rightPct >= U.EASY
};
const STATUS = { right: { word: 'Right', mark: '✓' }, wrong: { word: 'Wrong', mark: '✕' }, skipped: { word: 'Skipped', mark: '–' } };
