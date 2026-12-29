/* The daily game, and the sign-in page. */
UPSC.page('play', {
  nav: 'Daily 20',
  render(el) {
    const date = Store.today(); // a set started before midnight still counts for the day it was started
    if (!UPSC.mistakes().length) { el.innerHTML = `<div class="card empty">${Garden.plant(3)}<h1>No mistakes to play with</h1><p>Add a test and the ones you missed turn up here.</p></div>`; return; }
    Game.start(date);
    let card = null, answered = false;
    el.innerHTML = `<div class="play"><h1 class="sr">Daily 20</h1><div class="hud"></div><div class="steps" aria-hidden="true"></div><div id="stage"></div></div>`;
    const hud = el.querySelector('.hud'), steps = el.querySelector('.steps'), stage = el.querySelector('#stage');
    const head = gained => {
      const g = Game.state(date), s = Game.streak(date);
      hud.innerHTML = `<span class="hud-streak">${Game.flame(s.today)}<b>${s.now}</b><span>day streak</span></span><span class="hud-run">${g.run >= 2 ? `<b>${g.run}</b> right in a row` : `Question ${Math.min(g.done + (answered ? 0 : 1), g.size)} of ${g.size}`}</span><span class="hud-points"><b>${g.points}</b> points${gained ? `<em aria-hidden="true">+${gained}</em>` : ''}</span>`;
      steps.innerHTML = Array.from({ length: g.size }, (_, i) => `<i class="${g.steps[i] ? (g.steps[i].ok ? 'right' : 'wrong') : i === g.done ? 'now' : ''}"></i>`).join('');
    };
    const show = () => {
      const g = Game.state(date);
      if (g.finished) return finish();
      answered = false; head();
      const next = U.el(`<button type="button" class="btn big" hidden>${g.todo.length === 1 ? 'See how you did' : 'Next question'}</button>`);
      card = Question.card(UPSC.question(g.todo[0]), 'retry', { allowBack: false, game: date, onAnswer() {
        answered = true; const now = Game.state(date), last = now.steps[now.steps.length - 1];
        head(last.points); next.hidden = false; next.focus({ preventScroll: true });
      } });
      next.onclick = show;
      stage.replaceChildren(card, next); window.scrollTo(0, 0);
    };
    const finish = () => {
      card = null; steps.innerHTML = ''; hud.innerHTML = '';
      const g = Game.state(date), s = Game.streak(date), qs = g.steps.map(x => ({ ...x, q: UPSC.question(x.id) })).filter(x => x.q), missed = qs.filter(x => !x.ok);
      const was = k => { const l = qs.filter(x => x.q.status === k); return l.length ? `${l.filter(x => x.ok).length} of ${l.length} you ${k === 'skipped' ? 'skipped' : 'got wrong'} in the test` : ''; };
      const share = g.right / (g.size || 1);
      stage.innerHTML = `<div class="card done result"><div class="petals-fall" aria-hidden="true">${share >= .5 ? Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 6) * .18}s"></i>`).join('') : ''}</div>
        ${Game.flame(true)}<h2>${U.many(s.now, 'day')} in a row</h2>${Game.week(date)}
        <p class="big-line">${g.right} of ${g.size} right, ${g.points} points</p>
        <p>You won back ${U.list([was('wrong'), was('skipped')].filter(Boolean))}.${g.bestRun >= Game.RUN_FROM ? ` Best run: ${g.bestRun} in a row.` : ''}</p>
        ${Game.levelBar()}
        <p class="small">${s.spare ? `You have ${U.many(s.spare, 'spare day')}. If you miss a day, one is used and your streak carries on.` : `Play ${U.many(7 - s.now % 7, 'more day')} in a row to earn a spare day. It protects your streak if you miss one.`}</p>
        <div class="row"><a class="btn" href="#/revise">Practise 20 more</a><a class="btn soft" href="#/">Home</a></div></div>
        ${missed.length ? `<section class="card missed-list"><h2>Look at these once more</h2><ul>${missed.map(({ q }) => `<li><a href="${U.link('mistakes', { q: q.id })}">${UPSC.name(q.test)}, Q${q.n}</a><span>${U.rich(q.takeaway || q.topic)}</span></li>`).join('')}</ul></section>` : ''}`;
      window.scrollTo(0, 0);
    };
    const keys = e => {
      if (e.target.matches('textarea,input,select') || e.metaKey || e.ctrlKey || e.altKey || !card) return;
      const k = e.key.toLowerCase();
      if (!answered && k.length === 1 && 'abcd'.includes(k)) card.pick(k);
    };
    document.addEventListener('keydown', keys);
    show();
    return () => document.removeEventListener('keydown', keys);
  }
});
