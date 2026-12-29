/* Panels built on the study plan: subjects, syllabus, reading and what is coming next. */
UPSC.panel('subjects', {
  title: 'Subjects in the study plan', size: 'wide',
  render(el, { tests }) {
    if (!UPSC.plan.length) return false;
    const qs = tests.flatMap(t => t.questions), planned = U.group(UPSC.plan, p => p.subject);
    const rows = UPSC.subjects().map(s => { const list = qs.filter(q => q.subject === s), c = U.tally(list), all = planned.get(s) || [], taken = tests.filter(t => t.subject === s).length;
      return { name: s, c, share: c.share, taken, of: all.length, value: `${c.right} of ${c.n}`, tip: `${s}: ${c.right} right, ${c.wrong} wrong, ${c.skipped} skipped`, href: U.link('mistakes', { subject: s }) }; }).sort((a, b) => a.share - b.share);
    const later = [...planned].filter(([s]) => !rows.some(r => r.name === s) && !/Revision|CSAT/.test(s));
    el.innerHTML = `<p class="lede">${rows.map(r => `${U.esc(r.name)}: ${r.taken} of ${r.of} planned tests taken`).join('. ')}.</p>${Chart.bars(rows)}
      ${later.length ? `<h3 class="later-h">Still to come</h3><ul class="later">${later.map(([s, l]) => `<li><b>${U.esc(s)}</b><span>${U.many(l.length, 'test')} from ${U.date(l[0].date)}</span></li>`).join('')}</ul>` : ''}`;
  }
});

UPSC.panel('syllabus', {
  title: 'What this test covered',
  render(el, { test: t }) {
    if (!t.plan) return false;
    el.innerHTML = `<p class="lede">${U.esc(t.subject)}, ${U.date(t.date, { weekday: 'long', day: 'numeric', month: 'long' })}. From the study plan.</p><ul class="tags">${t.plan.syllabus.map(s => `<li>${U.esc(s)}</li>`).join('')}</ul>
      ${t.plan.reading.length ? `<details class="numbers reading"><summary>What to reread</summary>${t.plan.reading.map(([b, c]) => `<div><b>${U.esc(b)}</b>${c.length ? `<ul>${c.map(x => `<li>${U.esc(x)}</li>`).join('')}</ul>` : ''}</div>`).join('')}</details>` : ''}`;
  }
});

/* How much of what she missed she can now get right */
UPSC.panel('won-back', {
  title: 'Won back so far',
  render(el, { tests }) {
    const m = tests.flatMap(t => t.questions).filter(q => q.status !== 'right');
    const row = (name, l, extra) => { const got = l.filter(q => Store.grow(q.id).stage > 0).length; return { name, share: l.length ? got / l.length : 0, value: `${got} of ${l.length}`, tip: `${name}: ${got} of ${l.length} right on the latest try`, href: U.link('mistakes', extra) }; };
    const s = Game.streak(), l = Game.level();
    el.innerHTML = `<p class="lede">Questions you missed in a test and got right the last time you tried them.</p>${Chart.bars([row('Wrong in the test', m.filter(q => q.status === 'wrong'), { status: 'wrong' }), row('Skipped in the test', m.filter(q => q.status === 'skipped'), { status: 'skipped' })])}
      <div class="facts small-facts"><div><b>${s.best}</b><span>longest streak</span></div><div><b>${s.total}</b><span>${s.total === 1 ? 'day' : 'days'} played</span></div><div><b>${l.points.toLocaleString('en-IN')}</b><span>points, ${U.esc(l.name)}</span></div></div>`;
  }
});
