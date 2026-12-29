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
      el.innerHTML = `<div class="login card"><h1>Your account</h1><p>${U.esc(Cloud.user.email)}</p><p class="sync-line" role="status"></p><div class="row"><button type="button" class="btn soft" data-a="sync">Save now</button><button type="button" class="btn soft" data-a="out">Sign out</button></div></div>`;
      const line = el.querySelector('.sync-line'), draw = () => { line.textContent = Cloud.words(); };
      draw(); document.addEventListener('cloud', draw);
      el.onclick = async e => { const a = e.target.dataset.a; if (a === 'sync') { Cloud.set('saving'); Cloud.sync(); } if (a === 'out') { e.target.disabled = true; if (await Cloud.signOut()) UPSC.go(); else e.target.disabled = false; } };
      return () => document.removeEventListener('cloud', draw);
    }
    const again = Cloud.session && Cloud.session.email;
    el.innerHTML = `<form class="login card" novalidate>${Game.flame(true)}<h1>${again ? 'Welcome back' : 'Sign in to your notebook'}</h1>
      <p>${again ? 'Please sign in again. Nothing is lost.' : 'Your streak, answers and notes are kept online, so they follow you to any phone or laptop.'}</p>
      <label>Email<input type="email" name="email" autocomplete="username" required value="${U.esc(again || '')}"></label>
      <label>Password<input type="password" name="password" autocomplete="current-password" required></label>
      <p class="form-msg" role="alert"></p>
      <button class="btn big">Sign in</button>
      <div class="login-more"><button type="button" class="link" data-a="reset">Forgot password</button><button type="button" class="link" data-a="skip">Continue without signing in</button></div></form>`;
    const f = el.querySelector('form'), msg = f.querySelector('.form-msg'), go = f.querySelector('.btn.big');
    const say = (t, good) => { msg.textContent = t; msg.classList.toggle('good', !!good); };
    f.onsubmit = async e => {
      e.preventDefault(); say('');
      if (!f.email.value.trim() || !f.password.value) return say('Enter your email and password.');
      go.disabled = true; go.textContent = 'Signing in…';
      try { await Cloud.signIn(f.email.value.trim(), f.password.value); if (/login/.test(location.hash)) location.hash = '#/'; else UPSC.go(); }
      catch (err) { say(Cloud.explain(err)); go.disabled = false; go.textContent = 'Sign in'; }
    };
    f.onclick = async e => {
      const a = e.target.dataset.a;
      if (a === 'skip') { sessionStorage.setItem('upsc.skip', '1'); if (/login/.test(location.hash)) location.hash = '#/'; else UPSC.go(); }
      if (a === 'reset') {
        if (!f.email.value.trim()) { say('Type your email first, then tap “Forgot password”.'); return f.email.focus(); }
        try { await Cloud.reset(f.email.value.trim()); say('If that email has an account, a reset link is on its way. Check spam too.', true); } catch (err) { say(/EMAIL_NOT_FOUND/.test(err.code) ? 'If that email has an account, a reset link is on its way. Check spam too.' : Cloud.explain(err), /EMAIL_NOT_FOUND/.test(err.code)); }
      }
    };
    f.querySelector(again ? '[name=password]' : '[name=email]').focus();
  }
});
