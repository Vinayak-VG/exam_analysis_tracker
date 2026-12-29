/* Panels that look for patterns in the answers. */

const scopeLink = (test, params) => U.link('mistakes', { ...(test ? { test: test.id } : {}), ...params });
const shareRows = (qs, key, test, param, order) => {
  const rows = [...U.group(qs, key)].map(([name, list]) => ({ name, c: U.tally(list) }));
  rows.sort(order ? (a, b) => order.indexOf(a.name) - order.indexOf(b.name) : (a, b) => a.c.share - b.c.share || b.c.n - a.c.n);
  return rows.map(r => ({
    name: r.name, share: r.c.share, value: `${r.c.right} of ${r.c.n}`, c: r.c,
    tip: `${r.name}: ${r.c.right} right, ${r.c.wrong} wrong, ${r.c.skipped} skipped`,
    href: param && r.c.right < r.c.n ? scopeLink(test, { [param]: r.name }) : ''
  }));
};
const shareTable = (what, rows) => Chart.table([what, 'Questions', 'Right', 'Wrong', 'Skipped', 'Right share'], rows.map(r => [r.name, r.c.n, r.c.right, r.c.wrong, r.c.skipped, U.pct(r.share)]));

UPSC.panel('next', {
  title: 'What to work on next', size: 'wide',
  render(el, { tests }) {
    const qs = tests.flatMap(t => t.questions), tips = [];
    /* The test that asked most about a topic has its chapters in the study plan */
    const reading = topic => { const t = [...tests].sort((a, b) => b.questions.filter(q => q.topic === topic).length - a.questions.filter(q => q.topic === topic).length)[0]; return t.plan && t.plan.reading.length ? `Reread it: the chapters are listed under ${UPSC.name(t)}.` : 'Reread this before the next test.'; };
    const topics = shareRows(qs, q => q.topic).filter(r => r.c.n >= 5 && r.share < .5).slice(0, 2);
    topics.forEach(r => tips.push({ h: r.name, p: `${r.c.right} right out of ${r.c.n}. ${reading(r.name)}`, a: 'See the mistakes', u: U.link('mistakes', { topic: r.name }) }));
    const kinds = shareRows(qs, q => q.kind).filter(r => r.c.n >= 8), k = kinds[0], top = kinds[kinds.length - 1];
    if (k && top.share - k.share > .15) tips.push({ h: `“${k.name}” questions`, p: `${U.pct(k.share)} right, against ${U.pct(top.share)} on ${top.name.toLowerCase()}s. ${/How many/.test(k.name) ? 'You need to be sure of every statement here, so mark each one true or false before looking at the options.' : 'Slow down on this format.'}`, a: 'Practise this format', u: U.link('revise', { kind: k.name }) });
    const skip = qs.filter(q => q.status === 'skipped' && U.easyMiss(q));
    if (skip.length > 2) tips.push({ h: 'Questions you can attempt', p: `You skipped ${skip.length} that most people got right. That is up to ${U.num(skip.reduce((a, q) => a + U.lost(q), 0))} marks.`, a: 'See what you skipped', u: U.link('mistakes', { status: 'skipped', easy: 1 }) });
    if (!tips.length) return false;
    el.innerHTML = `<div class="tips">${tips.slice(0, 4).map(t => `<div><h3>${U.esc(t.h)}</h3><p>${U.esc(t.p)}</p><a href="${t.u}">${t.a}</a></div>`).join('')}</div>`;
  }
});

UPSC.panel('topics', {
  title: 'Topics, weakest first',
  render(el, { tests, test, opts }) {
    const rows = shareRows(tests.flatMap(t => t.questions), q => q.topic, test, 'topic');
    const show = opts.limit ? rows.filter(r => r.c.n >= 4).slice(0, opts.limit) : rows;
    el.innerHTML = Chart.bars(show) + (opts.limit ? `<a class="more" href="#/insights">All ${rows.length} topics</a>` : shareTable('Topic', rows));
  }
});

UPSC.panel('kinds', {
  title: 'By question format',
  render(el, { tests, test }) {
    const rows = shareRows(tests.flatMap(t => t.questions), q => q.kind, test, 'kind');
    el.innerHTML = `<p class="lede">How often you get each style of question right.</p>` + Chart.bars(rows) + shareTable('Format', rows);
  }
});

UPSC.panel('pace', {
  title: 'Through the paper',
  render(el, { tests }) {
    const qs = tests.flatMap(t => t.questions);
    const name = q => { const b = Math.floor((q.n - 1) / 10) * 10; return `Q${b + 1}–${b + 10}`; };
    const groups = [...U.group(qs, name)].map(([k, v]) => [k, U.tally(v)]);
    const last = groups[groups.length - 1][1], rest = U.tally(qs.filter(q => name(q) !== groups[groups.length - 1][0]));
    const a = last.skipped / last.n, b = rest.skipped / rest.n;
    el.innerHTML = `<p class="lede">${a > b * 1.4 && last.skipped > 2 ? `You skip more at the end: ${U.pct(a)} of the last ten questions, against ${U.pct(b)} before that. Keep some time for them.` : a < b * .7 ? 'You stay with the paper to the end and skip less in the last ten.' : 'Your skipping stays about even through the paper.'}</p>${Chart.legend()}
      ${groups.map(([k, c]) => `<div class="split-row"><span>${k}</span>${Chart.split(c, k)}<span class="split-nums"><span>✓ ${c.right}</span><span>✕ ${c.wrong}</span><span>– ${c.skipped}</span></span></div>`).join('')}`;
  }
});

UPSC.panel('risk', {
  title: 'When you take a chance',
  render(el, { tests }) {
    const qs = tests.flatMap(t => t.questions);
    const bands = [['Tough', 'under 40% got it right', q => q.rightPct < 40], ['Middling', '40 to 60%', q => q.rightPct >= 40 && q.rightPct < 60], ['Friendly', 'over 60%', q => q.rightPct >= 60]];
    const rows = bands.map(([n, d, f]) => { const l = qs.filter(f), c = U.tally(l), net = l.reduce((a, q) => a + (q.status === 'right' ? U.per(q) : q.status === 'wrong' ? -U.per(q) / 3 : 0), 0); return { n, d, c, net }; }).filter(r => r.c.tried);
    const tough = rows[0], pays = tough && tough.n === 'Tough' && tough.net > 0;
    el.innerHTML = `<p class="lede">A guess pays off if you are right more than 1 time in 4. ${tough && tough.n === 'Tough' ? (pays ? `Even on tough questions you were right ${tough.c.right} times in ${tough.c.tried}, so attempting them has helped.` : `On tough questions you were right ${tough.c.right} times in ${tough.c.tried}, so skip those you cannot narrow down.`) : ''}</p>
      <div class="scroll"><table class="tidy"><thead><tr><th>Question</th><th>Attempted</th><th>Right</th><th>Skipped</th><th>Marks gained</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${r.n}</b><small>${r.d}</small></td><td>${r.c.tried}</td><td>${U.pct(r.c.accuracy)}</td><td>${r.c.skipped}</td><td>${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${U.num(Math.abs(r.net), 1)}</td></tr>`).join('')}</tbody></table></div>`;
  }
});

UPSC.panel('traps', {
  title: 'What kind of wrong?',
  render(el, { tests, test }) {
    const w = tests.flatMap(t => t.questions).filter(q => q.pickedPct);
    if (!w.length) return false;
    const pop = w.filter(q => q.pickedPct >= 25), rare = w.filter(q => q.pickedPct < 12);
    el.innerHTML = `<div class="pairs">
      <a href="${scopeLink(test, { trap: 'rare' })}"><b>${rare.length}</b><span><strong>Rare picks</strong>Fewer than 12% chose the same option. Usually a gap in the basics or a misread question.</span></a>
      <a href="${scopeLink(test, { trap: 'popular' })}"><b>${pop.length}</b><span><strong>Popular traps</strong>At least 25% fell for the same option. The question was built to mislead, so learn the trick.</span></a></div>`;
  }
});

UPSC.panel('why', {
  title: 'Why marks slip away', live: true,
  render(el, { tests, test }) {
    const m = tests.flatMap(t => t.questions).filter(q => q.status !== 'right'), tagged = m.filter(q => Store.why(q.id));
    if (!tagged.length) { el.innerHTML = `<p class="lede">Tap a reason under any mistake, such as “${Store.WHY.misread}”. This card then shows which habit costs you the most marks.</p><a class="btn soft" href="${scopeLink(test, {})}">Tag some mistakes</a>`; return; }
    const total = tagged.reduce((a, q) => a + U.lost(q), 0);
    const rows = [...U.group(tagged, q => Store.why(q.id))].map(([k, l]) => { const lost = l.reduce((a, q) => a + U.lost(q), 0); return { name: Store.WHY[k], share: lost / total, value: `${U.num(lost, 1)} marks`, tip: `${Store.WHY[k]}: ${U.many(l.length, 'question')}, ${U.num(lost, 1)} marks`, href: scopeLink(test, { why: k }) }; }).sort((a, b) => b.share - a.share);
    el.innerHTML = `<p class="lede">${tagged.length} of ${m.length} mistakes tagged. ${rows[0].name} costs you the most.</p>${Chart.bars(rows)}`;
  }
});
