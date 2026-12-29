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

UPSC.page('login', {
  bare: true,
  render(el) {
    if (!Cloud.on) { el.innerHTML = '<div class="login card"><h1>Online saving is not set up yet</h1><p>Your progress is saved in this browser. Use “Save a backup” at the bottom of the page to keep a copy.</p><a class="btn soft" href="#/">Home</a></div>'; return; }
    if (Cloud.user) {
      el.innerHTML = `<div class="login card"><h1>${U.esc(Cloud.user.name)}’s notebook</h1><p class="sync-line" role="status"></p><div class="row"><button type="button" class="btn soft" data-a="sync">Save now</button><button type="button" class="btn soft" data-a="out">Switch name</button></div></div>`;
      const line = el.querySelector('.sync-line'), draw = () => { line.textContent = Cloud.words(); };
      draw(); document.addEventListener('cloud', draw);
      el.onclick = async e => { const a = e.target.dataset.a; if (a === 'sync') { Cloud.set('saving'); Cloud.sync(); } if (a === 'out') { e.target.disabled = true; if (await Cloud.signOut()) UPSC.go(); else e.target.disabled = false; } };
      return () => document.removeEventListener('cloud', draw);
    }
    el.innerHTML = `<form class="login card" novalidate>${Game.flame(true)}<h1>Who’s playing?</h1>
      <p>Your streak, answers and notes are kept online under your name, so they follow you to any phone or laptop.</p>
      <label>Your name<input type="text" name="who" maxlength="40" autocomplete="nickname" autocapitalize="words" spellcheck="false"></label>
      <p class="form-msg" role="alert"></p>
      <button class="btn big">Open my notebook</button>
      <button type="button" class="btn soft" data-a="new" hidden></button>
      <div class="login-more"><button type="button" class="link" data-a="skip">Continue without a name</button></div></form>`;
    const f = el.querySelector('form'), who = f.elements.who, msg = f.querySelector('.form-msg'), go = f.querySelector('.btn.big'), fresh = f.querySelector('[data-a=new]');
    const open = async isNew => {
      const name = Cloud.tidy(who.value); msg.textContent = '';
      if (!name) { msg.textContent = 'Type your name first.'; return who.focus(); }
      go.disabled = fresh.disabled = true; go.textContent = 'Opening…';
      try { await Cloud.signIn(name, isNew); if (/login/.test(location.hash)) location.hash = '#/'; else UPSC.go(); return; }
      catch (err) {
        fresh.hidden = err.code !== 'NEW';
        if (err.code === 'NEW') { msg.textContent = `There is no notebook called ${name} yet. If you have used one before, check the spelling.`; fresh.textContent = `Start a new one for ${name}`; }
        else msg.textContent = Cloud.explain(err);
      }
      go.disabled = fresh.disabled = false; go.textContent = 'Open my notebook';
    };
    f.onsubmit = e => { e.preventDefault(); open(false); };
    who.oninput = () => { fresh.hidden = true; msg.textContent = ''; };
    f.onclick = e => {
      const a = e.target.dataset.a;
      if (a === 'new') open(true);
      if (a === 'skip') { sessionStorage.setItem('upsc.skip', '1'); if (/login/.test(location.hash)) location.hash = '#/'; else UPSC.go(); }
    };
    who.focus();
  }
});
