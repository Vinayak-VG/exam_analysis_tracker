/* Pages. Each has a nav name (optional) and render(el, params, id). */
const grid = (el, layout, ctx) => {
  const g = U.el('<div class="grid"></div>'); el.append(g);
  UPSC.layout[layout].forEach(item => {
    const [id, opts] = Array.isArray(item) ? item : [item, {}], p = UPSC.panels[id];
    if (!p) return console.warn('No panel called', id);
    const card = U.el(`<section class="${p.bare ? 'bare' : 'card'} ${p.size || ''}" data-panel="${id}">${p.bare ? '' : `<h2>${U.esc(opts.title || p.title)}</h2>`}<div></div></section>`);
    try { if (p.render(card.lastElementChild, { ...ctx, opts }) !== false) g.append(card); }
    catch (e) { console.error('Panel ' + id, e); }
  });
  /* Half-width cards go into whichever column is shorter, so tall cards leave no gaps */
  let cols = null;
  [...g.children].forEach(card => {
    if (card.classList.contains('wide')) { cols = null; return; }
    if (!cols) { cols = U.el('<div class="cols wide"><div></div><div></div></div>'); card.before(cols); }
    const [a, b] = cols.children;
    (b.offsetHeight < a.offsetHeight ? b : a).append(card);
  });
};

/* Shared by Mistakes and Revise, so any filtered view can be practised. */
const FILTERS = {
  subject: (q, v) => q.subject === v, test: (q, v) => q.test.id === v, topic: (q, v) => q.topic === v, kind: (q, v) => q.kind === v, status: (q, v) => q.status === v,
  why: (q, v) => v === 'none' ? !Store.why(q.id) : Store.why(q.id) === v, easy: q => U.easyMiss(q),
  trap: (q, v) => q.pickedPct && (v === 'rare' ? q.pickedPct < 12 : q.pickedPct >= 25),
  stage: (q, v) => Store.grow(q.id).stage === +v, noted: q => !!Store.note(q.id)
};
const filtered = p => UPSC.mistakes().filter(q => Object.entries(FILTERS).every(([k, f]) => !p[k] || f(q, p[k])));

UPSC.page('home', { nav: 'Home', render(el) { el.append(U.el('<h1 class="sr">Home</h1>')); grid(el, 'home', { tests: UPSC.tests }); } });
UPSC.page('mistakes', {
  nav: 'Mistakes',
  render(el, p) {
    const params = { ...p };
    if (p.q) { delete params.q; }
    const uses = k => [...new Set(UPSC.mistakes().map(k))].sort();
    const select = (key, label, options) => `<label><span class="sr">${label}</span><select data-f="${key}" class="${params[key] ? 'on' : ''}"><option value="">${label}</option>${options.map(([v, n]) => `<option value="${U.esc(v)}"${String(params[key] ?? '') === String(v) ? ' selected' : ''}>${U.esc(n)}</option>`).join('')}</select></label>`;
    let mode = 'read';
    const order = { new: (a, b) => UPSC.tests.indexOf(b.test) - UPSC.tests.indexOf(a.test) || a.n - b.n, easy: (a, b) => b.rightPct - a.rightPct, hard: (a, b) => a.rightPct - b.rightPct, topic: (a, b) => a.topic.localeCompare(b.topic) || a.id.localeCompare(b.id) };
    el.innerHTML = `<div class="page-head"><h1>Wrong and skipped questions</h1><p id="count" aria-live="polite"></p></div>
      <div class="filters"><div class="kinds" role="group" aria-label="Which questions"></div>
      <div class="seg" role="group" aria-label="View"><button type="button" data-mode="read" aria-pressed="true">Quick read</button><button type="button" data-mode="retry" aria-pressed="false">Hide answers</button></div>
      <div class="selects">${UPSC.subjects().length > 1 ? select('subject', 'All subjects', UPSC.subjects().map(s => [s, s])) : ''}${select('test', 'All tests', UPSC.tests.map(t => [t.id, UPSC.name(t)]))}${select('topic', 'All topics', uses(q => q.topic).map(t => [t, t]))}${select('why', 'Any reason', [...Object.entries(Store.WHY), ['none', 'Not tagged yet']])}
      <label><span class="sr">Order</span><select data-sort><option value="new">Newest test first</option><option value="easy">Easiest first</option><option value="hard">Hardest first</option><option value="topic">Grouped by topic</option></select></label></div>
      <div class="selects" id="extra"${params.kind || params.trap || params.stage ? '' : ' hidden'}>${select('kind', 'All formats', uses(q => q.kind).map(t => [t, t]))}${select('trap', 'Any wrong option', [['popular', 'Popular traps'], ['rare', 'Rare picks']])}${select('stage', 'Any stage', Store.STAGES.map((s, i) => [i, s]))}</div>
      <div class="toggles"><button type="button" class="chip" data-t="easy" aria-pressed="${!!params.easy}">Most people got it right</button><button type="button" class="chip" data-t="noted" aria-pressed="${!!params.noted}">Has my note</button><button type="button" class="link" data-more>More filters</button><button type="button" class="link" data-clear>Clear filters</button><a class="btn soft" id="practise">Quiz me on these</a></div></div>
      <div id="list"></div>`;
    const list = el.querySelector('#list'), sortBox = el.querySelector('[data-sort]');
    let watcher;
    const draw = () => {
      if (watcher) watcher.disconnect();
      const both = filtered({ ...params, status: '' }), qs = both.filter(q => !params.status || q.status === params.status).sort(order[sortBox.value]);
      el.querySelector('.kinds').innerHTML = [['', 'Wrong and skipped', both.length], ['wrong', '✕ Wrong', both.filter(q => q.status === 'wrong').length], ['skipped', '– Skipped', both.filter(q => q.status === 'skipped').length]].map(([k, n, x]) => `<button type="button" data-kind="${k}" class="kind ${k}" aria-pressed="${(params.status || '') === k}"><b>${x}</b>${n}</button>`).join('');
      const lost = qs.reduce((a, q) => a + U.lost(q), 0);
      el.querySelector('#count').textContent = qs.length ? `${U.many(qs.length, 'question')}, worth ${U.num(lost, 1)} marks.` : '';
      el.querySelector('[data-clear]').hidden = !Object.values(params).some(Boolean);
      const go = el.querySelector('#practise'); go.hidden = !qs.length; go.href = U.link('revise', Object.fromEntries(Object.entries(params).filter(([, v]) => v)));
      list.innerHTML = qs.length ? '' : `<div class="card empty">${Garden.plant(3)}<p>No mistakes match these filters.</p></div>`;
      let i = 0;
      const more = n => { qs.slice(i, i + n).forEach(q => list.append(Question.card(q, mode))); i += n; };
      const target = p.q && qs.findIndex(q => q.id === p.q);
      more(Math.max(12, (target || 0) + 4));
      if (i < qs.length) {
        const end = U.el('<div class="sentinel"></div>'); list.after(end);
        watcher = new IntersectionObserver(e => { if (e[0].isIntersecting) { more(12); if (i >= qs.length) { watcher.disconnect(); end.remove(); } } }, { rootMargin: '900px' });
        el.querySelectorAll('.sentinel').forEach(s => s !== end && s.remove()); watcher.observe(end);
      } else el.querySelectorAll('.sentinel').forEach(s => s.remove());
    };
    const sync = () => { history.replaceState(null, '', U.link('mistakes', Object.fromEntries(Object.entries(params).filter(([, v]) => v)))); p = {}; draw(); };
    el.addEventListener('change', e => {
      if (e.target.dataset.f) { params[e.target.dataset.f] = e.target.value; e.target.classList.toggle('on', !!e.target.value); sync(); }
      if (e.target === sortBox) draw();
    });
    el.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'), t = e.target.closest('[data-t]'), kind = e.target.closest('[data-kind]');
      if (kind) { params.status = kind.dataset.kind; sync(); el.querySelector(`[data-kind="${params.status}"]`).focus({ preventScroll: true }); }
      if (m && m.tagName === 'BUTTON') { mode = m.dataset.mode; el.querySelectorAll('.seg [data-mode]').forEach(b => b.setAttribute('aria-pressed', b === m)); draw(); }
      if (t) { params[t.dataset.t] = params[t.dataset.t] ? '' : '1'; t.setAttribute('aria-pressed', !!params[t.dataset.t]); sync(); }
      if (e.target.closest('[data-more]')) { const x = el.querySelector('#extra'); x.hidden = !x.hidden; e.target.textContent = x.hidden ? 'More filters' : 'Fewer filters'; }
      if (e.target.closest('[data-clear]')) { Object.keys(params).forEach(k => delete params[k]); el.querySelectorAll('[data-f]').forEach(s => { s.value = ''; s.classList.remove('on'); }); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', false)); sync(); }
    });
    draw();
    if (p.q) focusCard(p.q);
  }
});

const focusCard = id => { const c = document.getElementById(id); if (!c) return; requestAnimationFrame(() => { c.scrollIntoView({ block: 'start' }); c.classList.add('found'); }); };

/* Extra practice: any filtered set, or 20 more after the daily game */
UPSC.page('revise', {
  parent: 'play',
  render(el, p) {
    const today = new Set((Store.data.days[Store.today()] || {}).set || []), pool = filtered(p), custom = Object.keys(p).some(k => FILTERS[k] && p[k]);
    const spare = pool.filter(q => !today.has(q.id)), qs = Game.choose(custom || !spare.length ? pool : spare);
    let i = 0, right = 0, answered = false, card = null;
    el.innerHTML = `<div class="revise"><h1 class="sr">Practice</h1><div class="steps" aria-hidden="true">${qs.map(() => '<i></i>').join('')}</div><div id="stage"></div></div>`;
    const stage = el.querySelector('#stage'), steps = el.querySelectorAll('.steps i');
    const show = () => {
      if (i >= qs.length) return finish();
      answered = false; steps[i].className = 'now';
      card = Question.card(qs[i], 'retry', { allowBack: false, onAnswer(ok) { answered = true; right += ok; steps[i].className = ok ? 'right' : 'wrong'; next.hidden = false; next.focus({ preventScroll: true }); } });
      const next = U.el(`<button type="button" class="btn big" hidden>${i === qs.length - 1 ? 'Finish' : 'Next question'}</button>`);
      next.onclick = () => { i++; show(); };
      stage.replaceChildren(card, next); window.scrollTo(0, 0);
    };
    const finish = () => {
      const c = Garden.counts(UPSC.mistakes()), daily = !Game.state().finished;
      stage.innerHTML = `<div class="card done">${qs.length ? `<div class="bouquet" aria-hidden="true">${qs.map(q => Garden.plant(Store.grow(q.id).stage)).join('')}</div><h2>${right} of ${qs.length} right this time</h2><p>${right ? 'You missed every one of these in the test.' : 'These are the hard ones. They are ready again tomorrow.'} ${c[3] ? `${U.many(c[3], 'mistake')} now in bloom.` : ''}</p>` : `<div class="bouquet">${Garden.plant(3)}</div><h2>Nothing matches</h2><p>No mistakes match these filters.</p>`}
        <div class="row">${daily ? '<a class="btn" href="#/play">Play today’s 20</a>' : '<button type="button" class="btn" id="again">Another set</button>'}<a class="btn soft" href="#/mistakes">Browse mistakes</a><a class="btn soft" href="#/">Home</a></div></div>`;
      const a = stage.querySelector('#again'); if (a) a.onclick = () => UPSC.go();
    };
    const keys = e => {
      if (e.target.matches('textarea,input,select') || e.metaKey || e.ctrlKey || e.altKey || !card) return;
      const k = e.key.toLowerCase();
      if (!answered && 'abcd'.includes(k) && k.length === 1) card.pick(k);
    };
    document.addEventListener('keydown', keys);
    show();
    return () => document.removeEventListener('keydown', keys);
  }
});

UPSC.page('insights', { nav: 'Insights', render(el) { el.append(U.el(`<div class="page-head"><h1>Insights</h1><p>${U.many(UPSC.all().length, 'question')} across ${U.many(UPSC.tests.length, 'test')}.</p></div>`)); grid(el, 'insights', { tests: UPSC.tests }); } });

UPSC.page('tests', {
  nav: 'Tests',
  render(el) {
    el.innerHTML = `<div class="page-head"><h1>Tests</h1></div><div class="tests">${[...UPSC.tests].reverse().map((t, i, a) => { const c = U.tally(t.questions);
      return `${UPSC.subjects().length > 1 && (!i || a[i - 1].subject !== t.subject) ? `<h2 class="subject-h">${U.esc(t.subject)}</h2>` : ''}<article class="card test"><div class="test-top"><div><h2><a href="${U.link('test/' + t.id)}">${U.esc(UPSC.name(t))}</a></h2><p>${U.esc(t.title)}</p><p class="when">${U.esc(t.subject)}${t.date ? ', ' + U.date(t.date) : ''}</p></div><p class="test-score">${U.num(t.score)}<small>/${t.total}</small></p></div>${Chart.split(c, UPSC.name(t))}<p class="split-nums"><span>✓ ${c.right} right</span><span>✕ ${c.wrong} wrong</span><span>– ${c.skipped} skipped</span></p><div class="row"><a class="btn soft" href="${U.link('test/' + t.id)}">Analysis</a><a class="btn soft" href="${U.link('test/' + t.id, { tab: 'questions' })}">Questions and answers</a></div></article>`; }).join('')}</div>`;
    const last = Math.max(...UPSC.tests.filter(t => t.plan).map(t => t.num)), soon = UPSC.plan.filter(p => p.num > last).slice(0, 4);
    if (soon.length) el.append(U.el(`<section class="card soon"><h2>Next in the study plan</h2><ol>${soon.map(p => `<li><div><b>Test ${p.num}</b><span>${U.date(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}${p.date < Store.today() ? ', not added yet' : ''}</span></div><div><b>${U.esc(p.subject)}</b><p>${U.esc(p.syllabus.join(', '))}</p></div></li>`).join('')}</ol></section>`));
  }
});

UPSC.page('test', {
  parent: 'tests',
  render(el, p, id) {
    const t = UPSC.test(id);
    if (!t) { el.innerHTML = '<div class="card empty"><p>This test isn’t in the notebook.</p><a class="btn soft" href="#/tests">All tests</a></div>'; return; }
    const tab = p.tab === 'questions' ? 'questions' : 'analysis', at = UPSC.tests.indexOf(t), prev = UPSC.tests[at - 1], next = UPSC.tests[at + 1];
    el.innerHTML = `<div class="page-head"><h1>${U.esc(UPSC.name(t))}</h1><p>${U.esc(t.title)}</p><div class="step">${prev ? `<a href="${U.link('test/' + prev.id, p.tab ? { tab } : null)}">← ${UPSC.name(prev)}</a>` : ''}${next ? `<a href="${U.link('test/' + next.id, p.tab ? { tab } : null)}">${UPSC.name(next)} →</a>` : ''}</div></div>
      <div class="seg tabs"><a href="${U.link('test/' + t.id)}"${tab === 'analysis' ? ' aria-current="page"' : ''}>Analysis</a><a href="${U.link('test/' + t.id, { tab: 'questions' })}"${tab === 'questions' ? ' aria-current="page"' : ''}>Questions and answers</a></div>`;
    if (tab === 'analysis') return grid(el, 'test', { tests: [t], test: t });
    const c = U.tally(t.questions), target = p.q && UPSC.question(p.q);
    const bar = U.el(`<div class="filters"><div class="toggles">${[['', 'All', c.n], ['wrong', 'Wrong', c.wrong], ['skipped', 'Skipped', c.skipped], ['right', 'Right', c.right]].map(([k, n, x], i) => `<button type="button" class="chip" data-s="${k}" aria-pressed="${!i}">${n} ${x}</button>`).join('')}</div></div>`), list = U.el('<div></div>');
    el.append(bar, list);
    t.questions.forEach(q => list.append(Question.card(q, 'full')));
    bar.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; bar.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b)); [...list.children].forEach(x => { x.hidden = b.dataset.s && x.dataset.status !== b.dataset.s; }); };
    if (target) focusCard(target.id);
  }
});
