/* Panels about progress over time. Each gets (element, {tests, test, opts}). */

UPSC.panel('latest', {
  size: 'wide', bare: true,
  render(el, { tests }) {
    const t = tests[tests.length - 1], prev = tests[tests.length - 2], c = U.tally(t.questions);
    const best = Math.max(...tests.map(x => x.score)), d = prev ? t.score - prev.score : 0;
    const cost = t.questions.filter(q => q.status === 'wrong').length * t.total / t.questions.length / 3;
    const g = Game.state(), s = Game.streak();
    el.innerHTML = `<div class="hero"><div>
        <p class="hero-kicker">${U.esc(UPSC.name(t))}, ${U.esc(t.title)}</p>
        <p class="hero-score">${U.num(t.score)}<small> out of ${t.total}</small></p>
        <p class="hero-line">${prev ? (d > 0 ? `Up ${U.num(d, 1)} marks from ${UPSC.name(prev)}` : d < 0 ? `Down ${U.num(-d, 1)} marks from ${UPSC.name(prev)}` : `Same as ${UPSC.name(prev)}`) + (tests.length > 1 && t.score === best ? ', and your best so far. ' : `. Your best is ${U.num(best)}. `) : ''}You got ${c.right} of the ${c.tried} you attempted. The ${c.wrong} wrong answers took away ${U.num(cost)} marks.</p>
        <a class="btn ghost" href="${U.link('test/' + t.id)}">See this test</a></div>
      <div class="hero-side">
        <div class="streak">${Game.flame(s.today)}<p><b>${s.now ? U.many(s.now, 'day') + ' in a row' : 'Start a streak'}</b>${g.finished ? `${g.right} of ${g.size} right today. See you tomorrow.` : g.done ? `${g.done} of ${g.size} done. Finish the set to ${s.now ? 'keep your streak' : 'light the flame'}.` : `Play today’s ${g.size} to ${s.now ? `make it ${s.now + 1}` : 'light the flame'}.`}</p></div>
        ${Game.week()}
        ${g.finished ? `<a class="btn soft" href="#/play">Today’s result</a>` : g.size ? `<a class="btn" href="#/play">${g.done ? 'Carry on' : `Play today’s ${g.size}`}</a>` : ''}
        ${Game.levelBar()}</div></div>`;
  }
});

UPSC.panel('trend', {
  title: 'Progress across tests', size: 'wide',
  METRICS: {
    score: { name: 'Score', unit: '', of: t => t.score / t.total * 100, tip: t => `${UPSC.name(t)}: ${U.num(t.score)} out of ${t.total}` },
    accuracy: { name: 'Accuracy', unit: '%', of: t => +(U.tally(t.questions).accuracy * 100).toFixed(1), tip: t => { const c = U.tally(t.questions); return `${UPSC.name(t)}: ${c.right} right of ${c.tried} attempted`; } },
    beat: { name: 'Percentile', unit: '%', of: t => +((t.of - t.rank) / t.of * 100).toFixed(1), tip: t => `${UPSC.name(t)}: rank ${t.rank.toLocaleString('en-IN')} of ${t.of.toLocaleString('en-IN')}` }
  },
  render(el, { tests }) {
    let key = 'score';
    const draw = () => {
      const m = this.METRICS[key], goal = key === 'score' ? Store.goal() : null;
      el.innerHTML = `<div class="tools"><div class="seg" role="group" aria-label="Measure">${Object.entries(this.METRICS).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === key}">${v.name}</button>`).join('')}</div>
        ${key === 'score' ? `<label class="goal-in">Goal <input type="number" min="0" max="100" step="1" inputmode="numeric" value="${goal ?? ''}" placeholder="Set"></label>` : ''}</div>
        ${Chart.line(tests.map(t => ({ x: UPSC.name(t), y: +m.of(t).toFixed(2), tip: m.tip(t), href: U.link('test/' + t.id) })), { goal, unit: m.unit, label: m.name })}
        ${Chart.table(['Test', 'Topic', 'Score', 'Accuracy', 'Rank'], tests.map(t => [UPSC.name(t), t.title, `${U.num(t.score)}/${t.total}`, U.pct(U.tally(t.questions).accuracy), `${t.rank} of ${t.of}`]))}`;
    };
    el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { key = b.dataset.m; draw(); el.querySelector(`[data-m="${key}"]`).focus(); } });
    el.addEventListener('change', e => { if (e.target.matches('.goal-in input')) { const v = parseFloat(e.target.value); Store.setGoal(Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : null); draw(); } });
    draw();
  }
});

UPSC.panel('splits', {
  title: 'Right, wrong and skipped',
  render(el, { tests }) {
    el.innerHTML = Chart.legend() + tests.map(t => { const c = U.tally(t.questions);
      return `<a class="split-row" href="${U.link('test/' + t.id)}"><span>${U.esc(UPSC.name(t))}</span>${Chart.split(c, UPSC.name(t))}<span class="split-nums"><span>✓ ${c.right}</span><span>✕ ${c.wrong}</span><span>– ${c.skipped}</span></span></a>`; }).join('');
  }
});

UPSC.panel('reach', {
  title: 'Marks within reach',
  render(el, { tests, test }) {
    const qs = tests.flatMap(t => t.questions).filter(U.easyMiss);
    if (!qs.length) { el.innerHTML = `<p class="lede">You got every question that most people got right.</p>`; return; }
    const w = qs.filter(q => q.status === 'wrong').length, s = qs.length - w;
    const gain = qs.reduce((a, q) => a + U.lost(q), 0) / tests.length;
    const avg = tests.reduce((a, t) => a + t.score, 0) / tests.length;
    el.innerHTML = `<p class="lede">You missed ${U.many(qs.length, 'question')} that at least ${U.EASY}% of people got right: ${w} wrong and ${s} skipped.</p>
      <div class="reach"><div><span>${test ? 'You scored' : 'Your average'}</span><b>${U.num(avg, 1)}</b></div><i aria-hidden="true">→</i><div class="better"><span>With those right</span><b>${U.num(avg + gain, 1)}</b></div></div>
      <a class="btn soft" href="${U.link('mistakes', { easy: 1, ...(test ? { test: test.id } : {}) })}">See these ${qs.length}</a>`;
  }
});

UPSC.panel('score-card', {
  size: 'wide', bare: true,
  render(el, { test: t }) {
    const c = U.tally(t.questions);
    el.innerHTML = `<div class="facts">
      <div><b>${U.num(t.score)}</b><span>out of ${t.total}</span></div>
      <div><b>${U.pct(c.accuracy)}</b><span>right when you attempted</span></div>
      <div><b>${t.rank.toLocaleString('en-IN')}</b><span>rank of ${t.of.toLocaleString('en-IN')}</span></div>
      <div><b>${U.num((t.of - t.rank) / t.of * 100, 1)}%</b><span>of people scored below you</span></div></div>`;
  }
});

UPSC.panel('map', {
  title: 'Question map', size: 'wide',
  render(el, { test: t }) {
    el.innerHTML = `${Chart.split(U.tally(t.questions), UPSC.name(t))}${Chart.legend()}<div class="map">${t.questions.map(q => `<a class="${q.status}" href="${U.link('test/' + t.id, { tab: 'questions', q: q.id })}" data-tip="${U.esc(`Q${q.n}, ${q.topic}. ${STATUS[q.status].word}. ${Math.round(q.rightPct)}% of people got it right.`)}" aria-label="Question ${q.n}, ${STATUS[q.status].word}"><span>${q.n}</span><small aria-hidden="true">${STATUS[q.status].mark}</small></a>`).join('')}</div>`;
  }
});
